import { createClient } from "@/lib/supabase/server";

import {
  type OccurrenceStatus,
  type ScheduleActivityKind,
} from "./catalog.ts";
import {
  findConflicts,
  type ConflictAssigneeMap,
  type ConflictOccurrence,
  type ScheduleConflict,
} from "./conflicts.ts";
import {
  addDaysIso,
  daysBetweenIso,
  deriveEndTimeInputValue,
  formatDateShort,
  getCurrentSemesterKey,
  getIsoWeekday,
  getMondayOfWeekIso,
  getSemesterFromDate,
  getSemesterKey,
  getSemesterLabel,
  getSemesterWeeks,
  getWeekEndIso,
  isValidIsoDate,
  parseSemesterKey,
  toTimeInputValue,
} from "./dates.ts";
import {
  calculateCompliance,
  formatComplianceFormula,
  getActivityHeatmap,
  getGeneralHeatmap,
  getHeatmapWeeks,
  type ComplianceSummary,
  type HeatmapActivityData,
  type HeatmapGeneralData,
} from "./heatmap.ts";
import { formatWeekdayMaskLabel, maskToWeekdays } from "./masks.ts";
import {
  canChangeActivityKind,
  canMarkDone,
  canMoveOccurrence,
  canSkipOccurrence,
  canUnmarkDone,
  canUnskipOccurrence,
  getEffectiveFixedEditDate,
  getOccurrenceStatus,
  groupOccurrencesByDay,
  isOccurrenceWithinWindow,
  isVariableActivityLocked,
  sortOccurrencesForDay,
} from "./occurrences.ts";
import type {
  AssignableProfile,
  DayGroup,
  ScheduleActivityAssigneeRow,
  ScheduleActivityPatternRow,
  ScheduleActivityRow,
  ScheduleAssignee,
  ScheduleOccurrenceRow,
  ScheduleOccurrenceView,
} from "./types.ts";
import { isValidUuid } from "./validators.ts";
import {
  buildRecentWeeksStrip,
  selectDetailOccurrence,
  summarizePreviousWeek,
  type DetailDateNotice,
  type PreviousWeekSummary,
  type RecentWeekStripCell,
} from "./views.ts";

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

const MAX_ENSURE_RANGE_DAYS = 365;

/**
 * Materializa de forma idempotente las ocurrencias de patrones vigentes en el
 * rango solicitado, dividiendo en bloques <= 365 días para respetar el tope
 * de 400 días de `schedule_ensure_occurrences`.
 */
export async function ensureOccurrencesRange(
  supabase: SupabaseServerClient,
  fromIso: string,
  toIso: string,
): Promise<void> {
  if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso) || toIso < fromIso) {
    return;
  }

  let cursor = fromIso;
  while (cursor <= toIso) {
    const remaining = daysBetweenIso(cursor, toIso);
    const chunkEnd =
      remaining >= MAX_ENSURE_RANGE_DAYS
        ? addDaysIso(cursor, MAX_ENSURE_RANGE_DAYS - 1)
        : toIso;

    const { error } = await supabase.rpc("schedule_ensure_occurrences", {
      p_from: cursor,
      p_to: chunkEnd,
    });

    if (error) {
      throw new Error("No se pudo actualizar el horario semanal.");
    }

    cursor = addDaysIso(chunkEnd, 1);
  }
}

function buildAssigneesMap(
  rows: readonly ScheduleActivityAssigneeRow[],
): Map<string, ScheduleAssignee[]> {
  const byActivity = new Map<string, ScheduleAssignee[]>();
  for (const row of rows) {
    const list = byActivity.get(row.activity_id) ?? [];
    list.push({
      profileId: row.profile_id,
      displayName: row.display_name,
    });
    byActivity.set(row.activity_id, list);
  }
  for (const list of byActivity.values()) {
    list.sort((a, b) => a.displayName.localeCompare(b.displayName, "es"));
  }
  return byActivity;
}

function toOccurrenceView(
  occ: ScheduleOccurrenceRow,
  activity: ScheduleActivityRow,
  assignees: ScheduleAssignee[],
): ScheduleOccurrenceView {
  return {
    id: occ.id,
    activityId: activity.id,
    kind: activity.kind,
    title: activity.title,
    time: activity.time,
    durationMinutes: activity.duration_minutes,
    notes: activity.notes,
    archivedAt: activity.archived_at,
    studySessionId: activity.study_session_id ?? null,
    originalDate: occ.original_date,
    scheduled_date: occ.scheduled_date,
    completed_at: occ.completed_at,
    completedByName: occ.completed_by_name,
    skipped_at: occ.skipped_at,
    skippedByName: occ.skipped_by_name,
    assignees,
  };
}

export type SchedulePersonFilterOption = {
  id: string;
  displayName: string;
};

export type WeekScheduleData = {
  mondayIso: string;
  weekEndIso: string;
  todayIso: string;
  selectedPersonId: string | null;
  peopleOptions: SchedulePersonFilterOption[];
  occurrences: ScheduleOccurrenceView[];
  dayGroups: DayGroup<ScheduleOccurrenceView>[];
  conflicts: ScheduleConflict[];
};

export async function loadWeekSchedule({
  supabase,
  mondayIso,
  todayIso,
  personId,
}: {
  supabase: SupabaseServerClient;
  mondayIso: string;
  todayIso: string;
  personId?: string | null;
}): Promise<WeekScheduleData> {
  const weekEndIso = getWeekEndIso(mondayIso);
  await ensureOccurrencesRange(supabase, mondayIso, weekEndIso);

  const [activitiesRes, assigneesRes, occurrencesRes] = await Promise.all([
    supabase
      .from("schedule_activities")
      .select(
        "id, kind, title, time, duration_minutes, notes, archived_at, study_session_id, created_by, created_at, updated_at",
      )
      .is("archived_at", null),
    supabase
      .from("schedule_activity_assignees")
      .select("activity_id, profile_id, display_name, created_at"),
    supabase
      .from("schedule_occurrences")
      .select(
        "id, activity_id, pattern_id, original_date, scheduled_date, completed_at, completed_by, completed_by_name, skipped_at, skipped_by, skipped_by_name, created_at, updated_at",
      )
      .gte("scheduled_date", mondayIso)
      .lte("scheduled_date", weekEndIso),
  ]);

  if (activitiesRes.error || assigneesRes.error || occurrencesRes.error) {
    throw new Error("No se pudo cargar la semana del horario.");
  }

  const activeActivities = (activitiesRes.data ?? []) as ScheduleActivityRow[];
  const activityById = new Map(activeActivities.map((act) => [act.id, act]));
  const assigneesMap = buildAssigneesMap(
    ((assigneesRes.data ?? []) as ScheduleActivityAssigneeRow[]).filter((row) =>
      activityById.has(row.activity_id),
    ),
  );

  const peopleById = new Map<string, string>();
  for (const list of assigneesMap.values()) {
    for (const assignee of list) {
      if (!peopleById.has(assignee.profileId)) {
        peopleById.set(assignee.profileId, assignee.displayName);
      }
    }
  }
  const peopleOptions: SchedulePersonFilterOption[] = [...peopleById.entries()]
    .map(([id, displayName]) => ({ id, displayName }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "es"));

  const normalizedPerson =
    personId && personId !== "todos" && isValidUuid(personId)
      ? personId
      : null;

  const allViews: ScheduleOccurrenceView[] = [];
  for (const occ of (occurrencesRes.data ?? []) as ScheduleOccurrenceRow[]) {
    const activity = activityById.get(occ.activity_id);
    if (!activity) {
      continue;
    }
    const assignees = assigneesMap.get(activity.id) ?? [];
    if (
      normalizedPerson &&
      !assignees.some((assignee) => assignee.profileId === normalizedPerson)
    ) {
      continue;
    }
    allViews.push(toOccurrenceView(occ, activity, assignees));
  }

  const dayGroups = groupOccurrencesByDay(allViews, mondayIso);

  const conflictAssignees: ConflictAssigneeMap = {};
  for (const [actId, list] of assigneesMap.entries()) {
    conflictAssignees[actId] = normalizedPerson
      ? list.filter((item) => item.profileId === normalizedPerson)
      : list;
  }
  const conflictInputs: ConflictOccurrence[] = allViews.map((occ) => ({
    id: occ.id,
    activity_id: occ.activityId,
    title: occ.title,
    scheduled_date: occ.scheduled_date,
    time: occ.time,
    duration_minutes: occ.durationMinutes,
  }));
  const conflicts = findConflicts(conflictInputs, conflictAssignees, {
    dateFrom: mondayIso,
    dateTo: weekEndIso,
  });

  return {
    mondayIso,
    weekEndIso,
    todayIso,
    selectedPersonId: normalizedPerson,
    peopleOptions,
    occurrences: allViews,
    dayGroups,
    conflicts,
  };
}

export type TodayOccurrenceItem = ScheduleOccurrenceView & {
  status: OccurrenceStatus;
  isResponsible: boolean;
  canMarkDone: boolean;
  canUnmarkDone: boolean;
};

export async function loadTodaySchedule({
  supabase,
  todayIso,
  profileId,
  canEditSchedule,
}: {
  supabase: SupabaseServerClient;
  todayIso: string;
  profileId: string;
  canEditSchedule: boolean;
}): Promise<TodayOccurrenceItem[]> {
  await ensureOccurrencesRange(supabase, todayIso, todayIso);

  const { data: occRows, error: occError } = await supabase
    .from("schedule_occurrences")
    .select(
      "id, activity_id, pattern_id, original_date, scheduled_date, completed_at, completed_by, completed_by_name, skipped_at, skipped_by, skipped_by_name, created_at, updated_at",
    )
    .eq("scheduled_date", todayIso);

  if (occError) {
    throw new Error("No se pudieron cargar las actividades de hoy.");
  }

  const occurrences = (occRows ?? []) as ScheduleOccurrenceRow[];
  if (occurrences.length === 0) {
    return [];
  }

  const activityIds = [...new Set(occurrences.map((occ) => occ.activity_id))];
  const [activitiesRes, assigneesRes] = await Promise.all([
    supabase
      .from("schedule_activities")
      .select(
        "id, kind, title, time, duration_minutes, notes, archived_at, study_session_id, created_by, created_at, updated_at",
      )
      .in("id", activityIds)
      .is("archived_at", null),
    supabase
      .from("schedule_activity_assignees")
      .select("activity_id, profile_id, display_name, created_at")
      .in("activity_id", activityIds),
  ]);

  if (activitiesRes.error || assigneesRes.error) {
    throw new Error("No se pudieron cargar las actividades de hoy.");
  }

  const activityById = new Map(
    ((activitiesRes.data ?? []) as ScheduleActivityRow[]).map((act) => [
      act.id,
      act,
    ]),
  );
  const assigneesMap = buildAssigneesMap(
    (assigneesRes.data ?? []) as ScheduleActivityAssigneeRow[],
  );

  const items: TodayOccurrenceItem[] = [];
  for (const occ of occurrences) {
    const activity = activityById.get(occ.activity_id);
    if (!activity) {
      continue;
    }
    const assignees = assigneesMap.get(activity.id) ?? [];
    const view = toOccurrenceView(occ, activity, assignees);
    const isStudyManaged = Boolean(activity.study_session_id);
    const isResponsible = assignees.some((item) => item.profileId === profileId);
    const actionCtx = {
      occurrence: view,
      todayIso,
      isEditor: canEditSchedule,
      isResponsible,
      activityArchived: false,
    };
    items.push({
      ...view,
      status: getOccurrenceStatus(view, todayIso),
      isResponsible,
      canMarkDone: !isStudyManaged && canMarkDone(actionCtx),
      canUnmarkDone: !isStudyManaged && canUnmarkDone(actionCtx),
    });
  }

  return sortOccurrencesForDay(items);
}

export type ActivityDetailOccurrence = {
  id: string;
  originalDate: string;
  scheduledDate: string;
  completedAt: string | null;
  completedByName: string | null;
  skippedAt: string | null;
  skippedByName: string | null;
  status: OccurrenceStatus;
  canMarkDone: boolean;
  canUnmarkDone: boolean;
  canSkip: boolean;
  canUnskip: boolean;
  canMove: boolean;
};

export type ActivityDetailView = {
  id: string;
  kind: ScheduleActivityKind;
  title: string;
  time: string | null;
  durationMinutes: number | null;
  notes: string | null;
  archivedAt: string | null;
  studySessionId: string | null;
  createdAt: string;
  weekdays: number[];
  weekdaysLabel: string;
  assignees: ScheduleAssignee[];
  isResponsible: boolean;
  canEditActivity: boolean;
  canArchiveActivity: boolean;
  todayIso: string;
  weekMondayIso: string;
  requestedDate: string | null;
  dateNotice: DetailDateNotice;
  occurrence: ActivityDetailOccurrence | null;
  semesterKey: string;
  semesterLabel: string;
  semesterCompliance: ComplianceSummary;
  semesterFormulaLabel: string;
  recentStrip: RecentWeekStripCell[];
};

export async function loadActivityDetail({
  supabase,
  activityId,
  requestedDate,
  todayIso,
  profileId,
  canEditSchedule,
}: {
  supabase: SupabaseServerClient;
  activityId: string;
  requestedDate?: string | null;
  todayIso: string;
  profileId: string;
  canEditSchedule: boolean;
}): Promise<ActivityDetailView | null> {
  if (!isValidUuid(activityId)) {
    return null;
  }

  const { data: activityData, error: activityError } = await supabase
    .from("schedule_activities")
    .select(
      "id, kind, title, time, duration_minutes, notes, archived_at, study_session_id, created_by, created_at, updated_at",
    )
    .eq("id", activityId)
    .maybeSingle();

  if (activityError) {
    throw new Error("No se pudo cargar la actividad.");
  }
  if (!activityData) {
    return null;
  }

  const activity = activityData as ScheduleActivityRow;
  const semesterKey = getCurrentSemesterKey(todayIso);
  const semesterWeeks = getSemesterWeeks(semesterKey);
  const semesterStart = semesterWeeks[0] ?? todayIso;
  const semesterEnd = getWeekEndIso(
    semesterWeeks[semesterWeeks.length - 1] ?? getMondayOfWeekIso(todayIso),
  );
  const stripStart = addDaysIso(getMondayOfWeekIso(todayIso), -49);
  const stripEnd = getWeekEndIso(getMondayOfWeekIso(todayIso));

  const ensureStart = stripStart < semesterStart ? stripStart : semesterStart;
  const ensureEnd = stripEnd > semesterEnd ? stripEnd : semesterEnd;
  await ensureOccurrencesRange(supabase, ensureStart, ensureEnd);

  const trimmedDate = requestedDate?.trim() ?? null;
  if (trimmedDate && isValidIsoDate(trimmedDate)) {
    const reqMonday = getMondayOfWeekIso(trimmedDate);
    const reqEnd = getWeekEndIso(reqMonday);
    if (reqMonday < ensureStart || reqEnd > ensureEnd) {
      await ensureOccurrencesRange(supabase, reqMonday, reqEnd);
    }
  }

  const [assigneesRes, patternsRes, occurrencesRes] = await Promise.all([
    supabase
      .from("schedule_activity_assignees")
      .select("activity_id, profile_id, display_name, created_at")
      .eq("activity_id", activityId),
    supabase
      .from("schedule_activity_patterns")
      .select("id, activity_id, weekday_mask, valid_from, valid_to, created_at")
      .eq("activity_id", activityId)
      .order("valid_from", { ascending: false }),
    supabase
      .from("schedule_occurrences")
      .select(
        "id, activity_id, pattern_id, original_date, scheduled_date, completed_at, completed_by, completed_by_name, skipped_at, skipped_by, skipped_by_name, created_at, updated_at",
      )
      .eq("activity_id", activityId)
      .order("scheduled_date", { ascending: true }),
  ]);

  if (assigneesRes.error || patternsRes.error || occurrencesRes.error) {
    throw new Error("No se pudo cargar el detalle de la actividad.");
  }

  const assignees =
    buildAssigneesMap(
      (assigneesRes.data ?? []) as ScheduleActivityAssigneeRow[],
    ).get(activityId) ?? [];
  const patterns = (patternsRes.data ?? []) as ScheduleActivityPatternRow[];
  const activePattern =
    patterns.find((pat) => pat.valid_to === null) ?? patterns[0] ?? null;
  const weekdays = activePattern
    ? maskToWeekdays(activePattern.weekday_mask)
    : [];
  const weekdaysLabel = activePattern
    ? formatWeekdayMaskLabel(activePattern.weekday_mask)
    : "";

  const occurrences = (occurrencesRes.data ?? []) as ScheduleOccurrenceRow[];
  const isResponsible = assignees.some((item) => item.profileId === profileId);
  const isArchived = activity.archived_at !== null;
  const studySessionId = activity.study_session_id ?? null;
  const isStudyManaged = studySessionId !== null;

  const { occurrence: targetRow, dateNotice } = selectDetailOccurrence(
    occurrences,
    trimmedDate,
    todayIso,
  );

  let detailOccurrence: ActivityDetailOccurrence | null = null;
  if (targetRow) {
    const actionCtx = {
      occurrence: targetRow,
      todayIso,
      isEditor: canEditSchedule,
      isResponsible,
      activityArchived: isArchived,
    };
    detailOccurrence = {
      id: targetRow.id,
      originalDate: targetRow.original_date,
      scheduledDate: targetRow.scheduled_date,
      completedAt: targetRow.completed_at,
      completedByName: targetRow.completed_by_name,
      skippedAt: targetRow.skipped_at,
      skippedByName: targetRow.skipped_by_name,
      status: getOccurrenceStatus(targetRow, todayIso),
      canMarkDone: !isStudyManaged && canMarkDone(actionCtx),
      canUnmarkDone: !isStudyManaged && canUnmarkDone(actionCtx),
      canSkip: !isStudyManaged && canSkipOccurrence(actionCtx),
      canUnskip: !isStudyManaged && canUnskipOccurrence(actionCtx),
      canMove: !isStudyManaged && canMoveOccurrence(actionCtx),
    };
  }

  const variableLocked =
    activity.kind === "variable" &&
    isVariableActivityLocked(occurrences[0] ?? null, todayIso);

  const semesterWeekSet = new Set(semesterWeeks);
  const semesterOccurrences = occurrences.filter((occ) =>
    semesterWeekSet.has(getMondayOfWeekIso(occ.scheduled_date)),
  );
  const semesterCompliance = calculateCompliance(semesterOccurrences, todayIso);
  const semesterFormulaLabel = formatComplianceFormula(semesterCompliance);
  const recentStrip = buildRecentWeeksStrip(occurrences, todayIso, 8);

  const referenceDate =
    detailOccurrence?.scheduledDate ??
    (trimmedDate && isValidIsoDate(trimmedDate) ? trimmedDate : todayIso);

  return {
    id: activity.id,
    kind: activity.kind,
    title: activity.title,
    time: activity.time,
    durationMinutes: activity.duration_minutes,
    notes: activity.notes,
    archivedAt: activity.archived_at,
    studySessionId,
    createdAt: activity.created_at,
    weekdays,
    weekdaysLabel,
    assignees,
    isResponsible,
    canEditActivity:
      canEditSchedule && !isArchived && !variableLocked && !isStudyManaged,
    canArchiveActivity: canEditSchedule && !isArchived && !isStudyManaged,
    todayIso,
    weekMondayIso: getMondayOfWeekIso(referenceDate),
    requestedDate: trimmedDate,
    dateNotice,
    occurrence: detailOccurrence,
    semesterKey,
    semesterLabel: getSemesterLabel(semesterKey),
    semesterCompliance,
    semesterFormulaLabel,
    recentStrip,
  };
}

export async function loadAssignableProfiles(
  supabase: SupabaseServerClient,
): Promise<AssignableProfile[]> {
  const { data, error } = await supabase.rpc(
    "schedule_list_assignable_profiles",
  );
  if (error) {
    throw new Error("No se pudieron cargar las personas disponibles.");
  }
  return (data ?? []) as AssignableProfile[];
}

export type ActivityFormInitialValues = {
  activityId: string;
  title: string;
  kind: ScheduleActivityKind;
  weekdays: number[];
  scheduledDate: string;
  noDate: boolean;
  time: string;
  endTime: string;
  durationMinutes: number | null;
  assigneeIds: string[];
  notes: string;
};

export type ActivityFormContext = {
  todayIso: string;
  currentWeekMondayIso: string;
  currentWeekEndIso: string;
  assignableProfiles: AssignableProfile[];
  weekOccurrencesForPreview: ConflictOccurrence[];
  weekAssigneesForPreview: ConflictAssigneeMap;
  initialValues: ActivityFormInitialValues | null;
  canChangeKind: boolean;
  effectiveFixedEditDate: string;
  isArchived: boolean;
  isVariableLocked: boolean;
  studySessionId: string | null;
};

export async function loadActivityFormContext({
  supabase,
  todayIso,
  activityId,
}: {
  supabase: SupabaseServerClient;
  todayIso: string;
  activityId?: string;
}): Promise<ActivityFormContext | null> {
  const currentWeekMondayIso = getMondayOfWeekIso(todayIso);
  const currentWeekEndIso = getWeekEndIso(currentWeekMondayIso);
  await ensureOccurrencesRange(
    supabase,
    currentWeekMondayIso,
    currentWeekEndIso,
  );

  const [assignableProfiles, weekDataRes, weekAssigneesRes, weekActivitiesRes] =
    await Promise.all([
      loadAssignableProfiles(supabase),
      supabase
        .from("schedule_occurrences")
        .select("id, activity_id, scheduled_date")
        .gte("scheduled_date", currentWeekMondayIso)
        .lte("scheduled_date", currentWeekEndIso),
      supabase
        .from("schedule_activity_assignees")
        .select("activity_id, profile_id, display_name, created_at"),
      supabase
        .from("schedule_activities")
        .select("id, title, time, duration_minutes, archived_at")
        .is("archived_at", null),
    ]);

  if (weekDataRes.error || weekAssigneesRes.error || weekActivitiesRes.error) {
    throw new Error("No se pudo preparar el formulario de actividad.");
  }

  const activeWeekActivities = new Map(
    (
      (weekActivitiesRes.data ?? []) as Array<{
        id: string;
        title: string;
        time: string | null;
        duration_minutes: number | null;
      }>
    ).map((row) => [row.id, row]),
  );

  const assigneesMap = buildAssigneesMap(
    ((weekAssigneesRes.data ?? []) as ScheduleActivityAssigneeRow[]).filter(
      (row) => activeWeekActivities.has(row.activity_id),
    ),
  );

  const weekAssigneesForPreview: ConflictAssigneeMap = {};
  for (const [actId, list] of assigneesMap.entries()) {
    if (actId !== activityId) {
      weekAssigneesForPreview[actId] = list;
    }
  }

  const weekOccurrencesForPreview: ConflictOccurrence[] = [];
  for (const occ of (weekDataRes.data ?? []) as Array<{
    id: string;
    activity_id: string;
    scheduled_date: string;
  }>) {
    if (occ.activity_id === activityId) {
      continue;
    }
    const act = activeWeekActivities.get(occ.activity_id);
    if (!act) {
      continue;
    }
    weekOccurrencesForPreview.push({
      id: occ.id,
      activity_id: occ.activity_id,
      title: act.title,
      scheduled_date: occ.scheduled_date,
      time: act.time,
      duration_minutes: act.duration_minutes,
    });
  }

  if (!activityId) {
    return {
      todayIso,
      currentWeekMondayIso,
      currentWeekEndIso,
      assignableProfiles,
      weekOccurrencesForPreview,
      weekAssigneesForPreview,
      initialValues: null,
      canChangeKind: true,
      effectiveFixedEditDate: todayIso,
      isArchived: false,
      isVariableLocked: false,
      studySessionId: null,
    };
  }

  if (!isValidUuid(activityId)) {
    return null;
  }

  const [activityRes, patternRes, assigneesActRes, occActRes] =
    await Promise.all([
      supabase
        .from("schedule_activities")
        .select(
          "id, kind, title, time, duration_minutes, notes, archived_at, study_session_id, created_by, created_at, updated_at",
        )
        .eq("id", activityId)
        .maybeSingle(),
      supabase
        .from("schedule_activity_patterns")
        .select("id, activity_id, weekday_mask, valid_from, valid_to, created_at")
        .eq("activity_id", activityId)
        .is("valid_to", null)
        .maybeSingle(),
      supabase
        .from("schedule_activity_assignees")
        .select("activity_id, profile_id, display_name, created_at")
        .eq("activity_id", activityId),
      supabase
        .from("schedule_occurrences")
        .select("id, original_date, scheduled_date, completed_at, skipped_at")
        .eq("activity_id", activityId)
        .order("scheduled_date", { ascending: true }),
    ]);

  if (
    activityRes.error ||
    patternRes.error ||
    assigneesActRes.error ||
    occActRes.error
  ) {
    throw new Error("No se pudo cargar la actividad para editar.");
  }

  if (!activityRes.data) {
    return null;
  }

  const activity = activityRes.data as ScheduleActivityRow;
  const openPattern =
    (patternRes.data as ScheduleActivityPatternRow | null) ?? null;
  const activityAssignees = (assigneesActRes.data ??
    []) as ScheduleActivityAssigneeRow[];
  const activityOccurrences = (occActRes.data ?? []) as Array<{
    id: string;
    original_date: string;
    scheduled_date: string;
    completed_at: string | null;
    skipped_at: string | null;
  }>;

  const variableOccurrence =
    activity.kind === "variable" ? (activityOccurrences[0] ?? null) : null;

  return {
    todayIso,
    currentWeekMondayIso,
    currentWeekEndIso,
    assignableProfiles,
    weekOccurrencesForPreview,
    weekAssigneesForPreview,
    initialValues: {
      activityId: activity.id,
      title: activity.title,
      kind: activity.kind,
      weekdays: openPattern ? maskToWeekdays(openPattern.weekday_mask) : [],
      scheduledDate: variableOccurrence?.scheduled_date ?? "",
      noDate: activity.kind === "variable" && !variableOccurrence,
      time: toTimeInputValue(activity.time),
      endTime: deriveEndTimeInputValue(activity.time, activity.duration_minutes),
      durationMinutes: activity.duration_minutes,
      assigneeIds: activityAssignees.map((row) => row.profile_id),
      notes: activity.notes ?? "",
    },
    canChangeKind: canChangeActivityKind(activityOccurrences, todayIso),
    effectiveFixedEditDate: getEffectiveFixedEditDate({
      occurrences: activityOccurrences,
      todayIso,
    }),
    isArchived: activity.archived_at !== null,
    isVariableLocked:
      activity.kind === "variable" &&
      isVariableActivityLocked(variableOccurrence, todayIso),
    studySessionId: activity.study_session_id ?? null,
  };
}

export type PendingTargetDay = {
  dateIso: string;
  weekday: number;
  label: string;
  isToday: boolean;
};

export type PendingOverdueItem = {
  occurrenceId: string;
  activityId: string;
  kind: ScheduleActivityKind;
  title: string;
  scheduledDate: string;
  dueLabel: string;
  time: string | null;
  durationMinutes: number | null;
  studySessionId: string | null;
  assignees: ScheduleAssignee[];
  occupiedTargetDates: string[];
};

export type PendingUnscheduledItem = {
  activityId: string;
  title: string;
  time: string | null;
  durationMinutes: number | null;
  assignees: ScheduleAssignee[];
};

export type PendingScheduleData = {
  todayIso: string;
  previousWeekSummary: PreviousWeekSummary;
  targetDays: PendingTargetDay[];
  overdueItems: PendingOverdueItem[];
  unscheduledItems: PendingUnscheduledItem[];
};

export async function loadPendingData({
  supabase,
  todayIso,
}: {
  supabase: SupabaseServerClient;
  todayIso: string;
}): Promise<PendingScheduleData> {
  const currentMonday = getMondayOfWeekIso(todayIso);
  const prevMonday = addDaysIso(currentMonday, -7);
  const graceStart = addDaysIso(todayIso, -7);
  const ensureFrom = prevMonday < graceStart ? prevMonday : graceStart;
  const ensureTo = addDaysIso(todayIso, 6);

  await ensureOccurrencesRange(supabase, ensureFrom, ensureTo);

  const [activitiesRes, assigneesRes, rangeOccRes] = await Promise.all([
    supabase
      .from("schedule_activities")
      .select(
        "id, kind, title, time, duration_minutes, notes, archived_at, study_session_id, created_by, created_at, updated_at",
      ),
    supabase
      .from("schedule_activity_assignees")
      .select("activity_id, profile_id, display_name, created_at"),
    supabase
      .from("schedule_occurrences")
      .select(
        "id, activity_id, pattern_id, original_date, scheduled_date, completed_at, completed_by, completed_by_name, skipped_at, skipped_by, skipped_by_name, created_at, updated_at",
      )
      .gte("scheduled_date", ensureFrom)
      .lte("scheduled_date", ensureTo),
  ]);

  if (activitiesRes.error || assigneesRes.error || rangeOccRes.error) {
    throw new Error("No se pudieron cargar las actividades pendientes.");
  }

  const allActivities = (activitiesRes.data ?? []) as ScheduleActivityRow[];
  const activityById = new Map(allActivities.map((act) => [act.id, act]));
  const activeActivities = allActivities.filter(
    (act) => act.archived_at === null,
  );
  const assigneesMap = buildAssigneesMap(
    (assigneesRes.data ?? []) as ScheduleActivityAssigneeRow[],
  );
  const rangeOccurrences = (rangeOccRes.data ?? []) as ScheduleOccurrenceRow[];

  const activeVariableIds = activeActivities
    .filter((act) => act.kind === "variable")
    .map((act) => act.id);

  let variableIdsWithOccurrence = new Set<string>();
  if (activeVariableIds.length > 0) {
    const { data: varOccRows, error: varOccError } = await supabase
      .from("schedule_occurrences")
      .select("activity_id")
      .in("activity_id", activeVariableIds);

    if (varOccError) {
      throw new Error("No se pudieron verificar las actividades sin fecha.");
    }
    variableIdsWithOccurrence = new Set(
      ((varOccRows ?? []) as Array<{ activity_id: string }>).map(
        (row) => row.activity_id,
      ),
    );
  }

  const occupiedByActivity = new Map<string, Set<string>>();
  for (const occ of rangeOccurrences) {
    if (occ.scheduled_date >= todayIso && occ.scheduled_date <= ensureTo) {
      const set = occupiedByActivity.get(occ.activity_id) ?? new Set<string>();
      set.add(occ.scheduled_date);
      occupiedByActivity.set(occ.activity_id, set);
    }
  }

  const overdueItems: PendingOverdueItem[] = [];
  for (const occ of rangeOccurrences) {
    const activity = activityById.get(occ.activity_id);
    if (!activity || activity.archived_at !== null) {
      continue;
    }
    if (
      occ.completed_at === null &&
      occ.skipped_at === null &&
      occ.scheduled_date < todayIso &&
      isOccurrenceWithinWindow(occ.scheduled_date, todayIso)
    ) {
      overdueItems.push({
        occurrenceId: occ.id,
        activityId: activity.id,
        kind: activity.kind,
        title: activity.title,
        scheduledDate: occ.scheduled_date,
        dueLabel: formatDateShort(occ.scheduled_date),
        time: activity.time,
        durationMinutes: activity.duration_minutes,
        studySessionId: activity.study_session_id ?? null,
        assignees: assigneesMap.get(activity.id) ?? [],
        occupiedTargetDates: [
          ...(occupiedByActivity.get(activity.id) ?? new Set()),
        ],
      });
    }
  }

  overdueItems.sort((a, b) => {
    if (a.scheduledDate !== b.scheduledDate) {
      return a.scheduledDate < b.scheduledDate ? -1 : 1;
    }
    return a.title.localeCompare(b.title, "es");
  });

  const unscheduledItems: PendingUnscheduledItem[] = activeActivities
    .filter(
      (act) =>
        act.kind === "variable" &&
        !act.study_session_id &&
        !variableIdsWithOccurrence.has(act.id),
    )
    .sort((a, b) => a.title.localeCompare(b.title, "es"))
    .map((act) => ({
      activityId: act.id,
      title: act.title,
      time: act.time,
      durationMinutes: act.duration_minutes,
      assignees: assigneesMap.get(act.id) ?? [],
    }));

  const previousWeekSummary = summarizePreviousWeek(
    rangeOccurrences.map((occ) => ({
      scheduled_date: occ.scheduled_date,
      completed_at: occ.completed_at,
      skipped_at: occ.skipped_at,
      archived: activityById.get(occ.activity_id)?.archived_at !== null,
    })),
    todayIso,
  );

  const targetDays: PendingTargetDay[] = Array.from(
    { length: 7 },
    (_, index) => {
      const dateIso = addDaysIso(todayIso, index);
      const shortDate = formatDateShort(dateIso);
      const capShort = shortDate.charAt(0).toUpperCase() + shortDate.slice(1);
      return {
        dateIso,
        weekday: getIsoWeekday(dateIso),
        label: index === 0 ? `Hoy · ${capShort}` : capShort,
        isToday: index === 0,
      };
    },
  );

  return {
    todayIso,
    previousWeekSummary,
    targetDays,
    overdueItems,
    unscheduledItems,
  };
}

export type SemesterSelectOption = {
  key: string;
  label: string;
};

export type HeatmapActivitySelectOption = {
  id: string;
  title: string;
  archived: boolean;
  weekdaysLabel: string;
};

export type HeatmapPageData = {
  todayIso: string;
  semesterKey: string;
  semesterLabel: string;
  semesterOptions: SemesterSelectOption[];
  mode: "general" | "actividad";
  general: HeatmapGeneralData;
  activityOptions: HeatmapActivitySelectOption[];
  selectedActivityId: string | null;
  activityHeatmap: HeatmapActivityData | null;
};

function buildSemesterOptions(
  todayIso: string,
  requestedSemesterKey: string,
  earliestDateIso?: string | null,
): SemesterSelectOption[] {
  const currentKey = getCurrentSemesterKey(todayIso);
  const keys = new Set<string>([currentKey, requestedSemesterKey]);

  const parsedCurrent = parseSemesterKey(currentKey);
  if (parsedCurrent) {
    const prevKey =
      parsedCurrent.half === 2
        ? getSemesterKey(parsedCurrent.year, 1)
        : getSemesterKey(parsedCurrent.year - 1, 2);
    const nextKey =
      parsedCurrent.half === 1
        ? getSemesterKey(parsedCurrent.year, 2)
        : getSemesterKey(parsedCurrent.year + 1, 1);
    keys.add(prevKey);
    keys.add(nextKey);
  }

  if (earliestDateIso && isValidIsoDate(earliestDateIso)) {
    const startSem = parseSemesterKey(getSemesterFromDate(earliestDateIso));
    const endSem = parsedCurrent;
    if (startSem && endSem) {
      let y = startSem.year;
      let h = startSem.half;
      let guard = 0;
      while (
        (y < endSem.year || (y === endSem.year && h <= endSem.half)) &&
        guard < 16
      ) {
        keys.add(getSemesterKey(y, h));
        if (h === 1) {
          h = 2;
        } else {
          h = 1;
          y += 1;
        }
        guard += 1;
      }
    }
  }

  return [...keys]
    .sort((a, b) => (a > b ? -1 : a < b ? 1 : 0))
    .map((key) => ({ key, label: getSemesterLabel(key) }));
}

export async function loadHeatmapData({
  supabase,
  semesterKey,
  todayIso,
  mode,
  requestedActivityId,
}: {
  supabase: SupabaseServerClient;
  semesterKey: string;
  todayIso: string;
  mode: "general" | "actividad";
  requestedActivityId?: string | null;
}): Promise<HeatmapPageData> {
  const weeks = getHeatmapWeeks(semesterKey, "recent-first");
  const rangeFrom = weeks[weeks.length - 1]?.mondayIso ?? todayIso;
  const rangeTo = weeks[0]?.endIso ?? todayIso;

  await ensureOccurrencesRange(supabase, rangeFrom, rangeTo);

  const [activitiesRes, patternsRes, occurrencesRes, earliestOccRes] =
    await Promise.all([
      supabase
        .from("schedule_activities")
        .select(
          "id, kind, title, time, duration_minutes, notes, archived_at, created_by, created_at, updated_at",
        )
        .eq("kind", "fija"),
      supabase
        .from("schedule_activity_patterns")
        .select("id, activity_id, weekday_mask, valid_from, valid_to, created_at")
        .order("valid_from", { ascending: false }),
      supabase
        .from("schedule_occurrences")
        .select("id, activity_id, scheduled_date, completed_at, skipped_at")
        .gte("scheduled_date", rangeFrom)
        .lte("scheduled_date", rangeTo),
      supabase
        .from("schedule_occurrences")
        .select("scheduled_date")
        .order("scheduled_date", { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);

  if (
    activitiesRes.error ||
    patternsRes.error ||
    occurrencesRes.error ||
    earliestOccRes.error
  ) {
    throw new Error("No se pudo cargar el mapa de calor.");
  }

  const fixedActivities = (activitiesRes.data ?? []) as ScheduleActivityRow[];
  const patterns = (patternsRes.data ?? []) as ScheduleActivityPatternRow[];
  const patternByActivity = new Map<string, ScheduleActivityPatternRow>();
  for (const pat of patterns) {
    const existing = patternByActivity.get(pat.activity_id);
    if (!existing || pat.valid_to === null) {
      patternByActivity.set(pat.activity_id, pat);
    }
  }

  const occurrences = (occurrencesRes.data ?? []) as Array<{
    id: string;
    activity_id: string;
    scheduled_date: string;
    completed_at: string | null;
    skipped_at: string | null;
  }>;

  const general = getGeneralHeatmap(
    fixedActivities,
    occurrences,
    todayIso,
    semesterKey,
  );

  const activityOptions: HeatmapActivitySelectOption[] = general.rows.map(
    (row) => {
      const pattern = patternByActivity.get(row.activityId);
      return {
        id: row.activityId,
        title: row.title,
        archived: row.archived,
        weekdaysLabel: pattern
          ? formatWeekdayMaskLabel(pattern.weekday_mask)
          : "",
      };
    },
  );

  const validRequested =
    requestedActivityId &&
    isValidUuid(requestedActivityId) &&
    activityOptions.some((opt) => opt.id === requestedActivityId)
      ? requestedActivityId
      : null;

  const selectedActivityId =
    validRequested ?? activityOptions[0]?.id ?? null;
  const selectedActivity = selectedActivityId
    ? fixedActivities.find((act) => act.id === selectedActivityId) ?? null
    : null;

  const activityHeatmap = selectedActivity
    ? getActivityHeatmap(
        { id: selectedActivity.id, title: selectedActivity.title },
        occurrences,
        todayIso,
        semesterKey,
      )
    : null;

  const earliestDateIso =
    (earliestOccRes.data as { scheduled_date?: string } | null)
      ?.scheduled_date ?? null;

  return {
    todayIso,
    semesterKey,
    semesterLabel: getSemesterLabel(semesterKey),
    semesterOptions: buildSemesterOptions(
      todayIso,
      semesterKey,
      earliestDateIso,
    ),
    mode,
    general,
    activityOptions,
    selectedActivityId,
    activityHeatmap,
  };
}
