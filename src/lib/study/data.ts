import type { StudyCategory, StudySectionType } from "./catalog.ts";
import {
  getStudySection,
  isStudyCategory,
  STUDY_SECTION_TYPES,
} from "./catalog.ts";
import {
  formatStudyDateTime,
  getThursdayIso,
  getWeekEndIso,
} from "./dates.ts";
import {
  deriveTopicStatus,
  getVisibleSectionTypes,
} from "./plan.ts";
import type {
  StudyDashboard,
  StudyHistorySession,
  StudyLink,
  StudyPersonOption,
  StudyPlanView,
  StudyPlanWeekView,
  StudySectionView,
  StudySessionSummary,
  StudySessionView,
  StudyTopicCard,
  StudyTopicRecord,
} from "./types.ts";
import { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type TopicRow = {
  id: string;
  title: string;
  category: string;
  reference: string | null;
  notes: string | null;
  links: unknown;
  created_by: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

type SessionJoinedRow = {
  id: string;
  plan_week_id: string;
  topic_id: string;
  scheduled_date: string;
  scheduled_time: string | null;
  scheduled_end_time: string | null;
  completed_at: string | null;
  study_topics:
    | { title: string; category: string; reference: string | null }
    | Array<{ title: string; category: string; reference: string | null }>
    | null;
  study_plan_weeks:
    | { week_index: number; week_start: string }
    | Array<{ week_index: number; week_start: string }>
    | null;
};

type PlanWeekRow = {
  id: string;
  plan_id: string;
  week_index: number;
  week_start: string;
  category: string;
  is_manual: boolean;
};

type PlanRow = {
  id: string;
  month_start: string;
  study_plan_weeks: PlanWeekRow[] | null;
};

type SessionRow = {
  id: string;
  plan_week_id: string;
  topic_id: string;
  scheduled_date: string;
  scheduled_time: string | null;
  scheduled_end_time: string | null;
  completed_at: string | null;
  created_by: string | null;
};

type SectionRow = {
  section_type: string;
  position: number;
  body: string;
  links: unknown;
  responsible_user_id: string | null;
  responsible_name: string | null;
};

export function normalizeStoredLinks(value: unknown): StudyLink[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const links: StudyLink[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const record = item as Record<string, unknown>;
    const url = typeof record.url === "string" ? record.url.trim() : "";
    if (!url) {
      continue;
    }
    const label = typeof record.label === "string" ? record.label.trim() : "";
    links.push({ label, url });
  }
  return links;
}

function normalizeCategory(value: string): StudyCategory {
  return isStudyCategory(value) ? value : "familia";
}

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value ?? null;
}

function mapTopicRow(row: TopicRow): StudyTopicRecord {
  return {
    id: row.id,
    title: row.title,
    category: normalizeCategory(row.category),
    reference: row.reference,
    notes: row.notes,
    links: normalizeStoredLinks(row.links),
    createdBy: row.created_by,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSessionSummary(row: SessionJoinedRow): StudySessionSummary | null {
  const topic = firstRelation(row.study_topics);
  const week = firstRelation(row.study_plan_weeks);
  if (!topic || !week) {
    return null;
  }
  return {
    id: row.id,
    planWeekId: row.plan_week_id,
    topicId: row.topic_id,
    scheduledDate: row.scheduled_date,
    scheduledTime: row.scheduled_time,
    scheduledEndTime: row.scheduled_end_time ?? null,
    completedAt: row.completed_at,
    topicTitle: topic.title,
    topicCategory: normalizeCategory(topic.category),
    topicReference: topic.reference,
    weekIndex: week.week_index,
    weekStart: week.week_start,
  };
}

export async function loadEstudioDashboard({
  supabase,
  monthStart,
  isAdmin,
  canCreateTopics,
}: {
  supabase: SupabaseServerClient;
  monthStart: string;
  isAdmin: boolean;
  canCreateTopics: boolean;
}): Promise<StudyDashboard> {
  const [topicsResult, planResult, sessionsResult] = await Promise.all([
    supabase
      .from("study_topics")
      .select(
        "id, title, category, reference, notes, links, created_by, archived_at, created_at, updated_at",
      )
      .order("updated_at", { ascending: false }),
    supabase
      .from("study_month_plans")
      .select(
        "id, month_start, study_plan_weeks (id, plan_id, week_index, week_start, category, is_manual)",
      )
      .eq("month_start", monthStart)
      .maybeSingle(),
    supabase
      .from("study_sessions")
      .select(
        "id, plan_week_id, topic_id, scheduled_date, scheduled_time, scheduled_end_time, completed_at, study_topics (title, category, reference), study_plan_weeks (week_index, week_start)",
      )
      .order("scheduled_date", { ascending: true }),
  ]);

  if (topicsResult.error || planResult.error || sessionsResult.error) {
    throw new Error("No se pudo cargar el Estudio bíblico.");
  }

  const topics = ((topicsResult.data ?? []) as TopicRow[]).map(mapTopicRow);
  const sessions = ((sessionsResult.data ?? []) as SessionJoinedRow[])
    .map(mapSessionSummary)
    .filter((session): session is StudySessionSummary => session !== null);

  const sessionByTopic = new Map<string, StudySessionSummary>();
  const sessionByWeek = new Map<string, StudySessionSummary>();
  for (const session of sessions) {
    sessionByTopic.set(session.topicId, session);
    sessionByWeek.set(session.planWeekId, session);
  }

  const topicCards: StudyTopicCard[] = topics.map((topic) => {
    const session = sessionByTopic.get(topic.id) ?? null;
    const status = deriveTopicStatus({
      archivedAt: topic.archivedAt,
      hasActiveSession: Boolean(session && !session.completedAt),
    });
    return {
      id: topic.id,
      title: topic.title,
      category: topic.category,
      reference: topic.reference,
      status,
      archivedAt: topic.archivedAt,
      session: session
        ? {
            id: session.id,
            scheduledDate: session.scheduledDate,
            scheduledTime: session.scheduledTime,
            scheduledEndTime: session.scheduledEndTime,
            completedAt: session.completedAt,
          }
        : null,
      linksCount: topic.links.length,
      updatedAt: topic.updatedAt,
    };
  });

  const activeSessionTopics = new Set(
    sessions.filter((session) => !session.completedAt).map((s) => s.topicId),
  );
  const unusedAvailableByCategory = new Map<StudyCategory, number>();
  for (const topic of topics) {
    if (topic.archivedAt || activeSessionTopics.has(topic.id)) {
      continue;
    }
    unusedAvailableByCategory.set(
      topic.category,
      (unusedAvailableByCategory.get(topic.category) ?? 0) + 1,
    );
  }
  const availableByCategory = new Map<StudyCategory, number>();
  for (const topic of topics) {
    if (topic.archivedAt) {
      continue;
    }
    availableByCategory.set(
      topic.category,
      (availableByCategory.get(topic.category) ?? 0) + 1,
    );
  }

  const planRow = (planResult.data as PlanRow | null) ?? null;
  let plan: StudyPlanView | null = null;
  if (planRow) {
    const weeks: StudyPlanWeekView[] = [
      ...(planRow.study_plan_weeks ?? []),
    ]
      .sort((a, b) => a.week_index - b.week_index)
      .map((week) => {
        const session = sessionByWeek.get(week.id) ?? null;
        const category = normalizeCategory(week.category);
        const available = session
          ? (availableByCategory.get(category) ?? 0) > 0
          : (unusedAvailableByCategory.get(category) ?? 0) > 0;
        return {
          id: week.id,
          planId: week.plan_id,
          weekIndex: week.week_index,
          weekStart: week.week_start,
          category,
          isManual: week.is_manual,
          session,
          hasAvailableTopic: available,
        };
      });
    plan = { id: planRow.id, monthStart: planRow.month_start, weeks };
  }

  const incompleteSessions = sessions
    .filter((session) => !session.completedAt)
    .sort((a, b) => {
      if (a.scheduledDate !== b.scheduledDate) {
        return a.scheduledDate < b.scheduledDate ? -1 : 1;
      }
      return (a.scheduledTime ?? "").localeCompare(b.scheduledTime ?? "");
    });
  const nextSession = incompleteSessions[0] ?? null;
  const upcomingSessions = incompleteSessions.slice(1);

  const historySessions: StudyHistorySession[] = sessions
    .filter(
      (session): session is StudySessionSummary & { completedAt: string } =>
        Boolean(session.completedAt),
    )
    .sort((a, b) =>
      a.completedAt < b.completedAt ? 1 : a.completedAt > b.completedAt ? -1 : 0,
    )
    .map((session) => ({
      id: session.id,
      topicId: session.topicId,
      topicTitle: session.topicTitle,
      topicCategory: session.topicCategory,
      topicReference: session.topicReference,
      scheduledDate: session.scheduledDate,
      scheduledTime: session.scheduledTime,
      scheduledEndTime: session.scheduledEndTime,
      completedAt: session.completedAt,
    }));

  const archivedTopics = topicCards
    .filter((topic) => topic.status === "abordado")
    .sort((a, b) =>
      (b.archivedAt ?? "").localeCompare(a.archivedAt ?? ""),
    );

  return {
    monthStart,
    plan,
    nextSession,
    upcomingSessions,
    topics: topicCards,
    historySessions,
    archivedTopics,
    canCreateTopics,
    isAdmin,
  };
}

export async function loadStudyTopic(
  supabase: SupabaseServerClient,
  topicId: string,
): Promise<{
  topic: StudyTopicRecord;
  session: StudySessionSummary | null;
} | null> {
  const { data: topicData, error: topicError } = await supabase
    .from("study_topics")
    .select(
      "id, title, category, reference, notes, links, created_by, archived_at, created_at, updated_at",
    )
    .eq("id", topicId)
    .maybeSingle();

  if (topicError) {
    throw new Error("No se pudo cargar el tema.");
  }
  if (!topicData) {
    return null;
  }

  const { data: sessionData, error: sessionError } = await supabase
    .from("study_sessions")
    .select(
      "id, plan_week_id, topic_id, scheduled_date, scheduled_time, scheduled_end_time, completed_at, study_topics (title, category, reference), study_plan_weeks (week_index, week_start)",
    )
    .eq("topic_id", topicId)
    .maybeSingle();

  if (sessionError) {
    throw new Error("No se pudo cargar el tema.");
  }

  return {
    topic: mapTopicRow(topicData as TopicRow),
    session: sessionData
      ? mapSessionSummary(sessionData as SessionJoinedRow)
      : null,
  };
}

export type PlanWeekBasic = {
  id: string;
  planId: string;
  monthStart: string;
  weekIndex: number;
  weekStart: string;
  weekEnd: string;
  category: StudyCategory;
  isManual: boolean;
  defaultDate: string;
  sessionId: string | null;
};

export async function loadPlanWeekBasic(
  supabase: SupabaseServerClient,
  planWeekId: string,
): Promise<PlanWeekBasic | null> {
  const { data, error } = await supabase
    .from("study_plan_weeks")
    .select(
      "id, plan_id, week_index, week_start, category, is_manual, study_month_plans (month_start)",
    )
    .eq("id", planWeekId)
    .maybeSingle();

  if (error) {
    throw new Error("No se pudo cargar la semana del plan.");
  }
  if (!data) {
    return null;
  }

  const row = data as PlanWeekRow & {
    study_month_plans:
      | { month_start: string }
      | Array<{ month_start: string }>
      | null;
  };
  const plan = firstRelation(row.study_month_plans);
  if (!plan) {
    return null;
  }

  const { data: sessionData, error: sessionError } = await supabase
    .from("study_sessions")
    .select("id")
    .eq("plan_week_id", planWeekId)
    .maybeSingle();

  if (sessionError) {
    throw new Error("No se pudo cargar la semana del plan.");
  }

  return {
    id: row.id,
    planId: row.plan_id,
    monthStart: plan.month_start,
    weekIndex: row.week_index,
    weekStart: row.week_start,
    weekEnd: getWeekEndIso(row.week_start),
    category: normalizeCategory(row.category),
    isManual: row.is_manual,
    defaultDate: getThursdayIso(row.week_start),
    sessionId: (sessionData as { id: string } | null)?.id ?? null,
  };
}

export async function loadSessionCandidates(
  supabase: SupabaseServerClient,
  planWeekId: string,
  category: StudyCategory,
  excludeSessionId?: string,
): Promise<StudyTopicRecord[]> {
  const [topicsResult, sessionsResult] = await Promise.all([
    supabase
      .from("study_topics")
      .select(
        "id, title, category, reference, notes, links, created_by, archived_at, created_at, updated_at",
      )
      .eq("category", category)
      .is("archived_at", null)
      .order("title", { ascending: true }),
    supabase.from("study_sessions").select("id, topic_id, plan_week_id"),
  ]);

  if (topicsResult.error || sessionsResult.error) {
    throw new Error("No se pudieron cargar los temas disponibles.");
  }

  const usedTopicIds = new Set(
    (
      (sessionsResult.data ?? []) as Array<{
        id: string;
        topic_id: string;
        plan_week_id: string;
      }>
    )
      .filter((session) => session.id !== excludeSessionId)
      .map((session) => session.topic_id),
  );

  return ((topicsResult.data ?? []) as TopicRow[])
    .map(mapTopicRow)
    .filter((topic) => !usedTopicIds.has(topic.id));
}

export async function loadPeopleOptions(
  supabase: SupabaseServerClient,
): Promise<StudyPersonOption[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name")
    .eq("is_active", true)
    .order("display_name", { ascending: true });

  if (error) {
    throw new Error("No se pudieron cargar los responsables.");
  }

  return ((data ?? []) as Array<{ id: string; display_name: string }>).map(
    (person) => ({ id: person.id, displayName: person.display_name }),
  );
}

function normalizeSectionType(value: string): StudySectionType | null {
  return (STUDY_SECTION_TYPES as readonly string[]).includes(value)
    ? (value as StudySectionType)
    : null;
}

export async function loadStudySession(
  supabase: SupabaseServerClient,
  sessionId: string,
): Promise<StudySessionView | null> {
  const { data: sessionData, error: sessionError } = await supabase
    .from("study_sessions")
    .select(
      "id, plan_week_id, topic_id, scheduled_date, scheduled_time, scheduled_end_time, completed_at, created_by",
    )
    .eq("id", sessionId)
    .maybeSingle();

  if (sessionError) {
    throw new Error("No se pudo cargar la sesión.");
  }
  if (!sessionData) {
    return null;
  }

  const session = sessionData as SessionRow;

  const [topicResult, weekResult, sectionsResult] = await Promise.all([
    supabase
      .from("study_topics")
      .select(
        "id, title, category, reference, notes, links, created_by, archived_at, created_at, updated_at",
      )
      .eq("id", session.topic_id)
      .maybeSingle(),
    supabase
      .from("study_plan_weeks")
      .select("id, plan_id, week_index, week_start, category, is_manual")
      .eq("id", session.plan_week_id)
      .maybeSingle(),
    supabase
      .from("study_session_sections")
      .select(
        "section_type, position, body, links, responsible_user_id, responsible_name",
      )
      .eq("session_id", session.id)
      .order("position", { ascending: true }),
  ]);

  if (topicResult.error || weekResult.error || sectionsResult.error) {
    throw new Error("No se pudo cargar la sesión.");
  }
  if (!topicResult.data || !weekResult.data) {
    return null;
  }

  const topic = mapTopicRow(topicResult.data as TopicRow);
  const week = weekResult.data as PlanWeekRow;

  const rawSections = ((sectionsResult.data ?? []) as SectionRow[])
    .map((row) => ({
      type: normalizeSectionType(row.section_type),
      body: row.body ?? "",
      links: normalizeStoredLinks(row.links),
      responsibleUserId: row.responsible_user_id,
      responsibleName: row.responsible_name,
    }))
    .filter(
      (section): section is {
        type: StudySectionType;
        body: string;
        links: StudyLink[];
        responsibleUserId: string | null;
        responsibleName: string | null;
      } => section.type !== null,
    );

  const visibleTypes = new Set(
    getVisibleSectionTypes(
      Object.fromEntries(
        rawSections.map((section) => [
          section.type,
          { body: section.body, links: section.links },
        ]),
      ),
    ),
  );

  const sections: StudySectionView[] = rawSections
    .filter((section) => visibleTypes.has(section.type))
    .map((section) => {
      const definition = getStudySection(section.type);
      return {
        type: section.type,
        position: definition.position,
        label: definition.label,
        body: section.body,
        links: section.links,
        responsibleUserId: section.responsibleUserId,
        responsibleName: section.responsibleName,
      };
    })
    .sort((a, b) => a.position - b.position);

  return {
    id: session.id,
    planWeekId: session.plan_week_id,
    topicId: session.topic_id,
    scheduledDate: session.scheduled_date,
    scheduledTime: session.scheduled_time,
    scheduledEndTime: session.scheduled_end_time ?? null,
    completedAt: session.completed_at,
    weekIndex: week.week_index,
    weekStart: week.week_start,
    planCategory: normalizeCategory(week.category),
    topic,
    sections,
    createdBy: session.created_by,
  };
}

export function getSessionDateSummary(session: {
  scheduledDate: string;
  scheduledTime: string | null;
  scheduledEndTime?: string | null;
}): string {
  return formatStudyDateTime(
    session.scheduledDate,
    session.scheduledTime,
    session.scheduledEndTime,
  );
}
