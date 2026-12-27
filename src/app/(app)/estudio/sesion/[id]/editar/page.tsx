import type { Metadata } from "next";
import { Suspense } from "react";

import { StudyNotice } from "@/components/study/notice";
import { StudyPageHeader } from "@/components/study/page-header";
import {
  SessionForm,
  type SessionFormInitial,
} from "@/components/study/session-form";
import { StudySkeleton } from "@/components/study/study-skeleton";
import { createClient } from "@/lib/supabase/server";
import { getStudyCategoryLabel } from "@/lib/study/catalog";
import {
  loadPeopleOptions,
  loadPlanWeekBasic,
  loadSessionCandidates,
  loadStudySession,
} from "@/lib/study/data";
import {
  formatMonthLabel,
  formatStudyDateTime,
  formatWeekRange,
  toTimeInputValue,
} from "@/lib/study/dates";
import { requireStudyPage } from "@/lib/study/page-access";
import { isValidUuid } from "@/lib/study/validators";

export const metadata: Metadata = {
  title: "Editar sesión",
};

type EditarSesionPageProps = {
  params: Promise<{ id: string }>;
};

export default function EditarSesionPage({ params }: EditarSesionPageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense
        fallback={<StudySkeleton message="Cargando la sesión…" />}
      >
        <EditarSesionContent params={params} />
      </Suspense>
    </main>
  );
}

async function EditarSesionContent({ params }: EditarSesionPageProps) {
  await requireStudyPage("admin");
  const { id } = await params;

  const backToProgram = (
    <StudyNotice
      title="La sesión ya no está disponible"
      message="Vuelve al plan del mes para elegir una semana y armar la sesión de nuevo."
      href="/estudio?tab=programa"
      linkLabel="Ver el plan del mes"
    />
  );

  if (!isValidUuid(id)) {
    return backToProgram;
  }

  const supabase = await createClient();
  const session = await loadStudySession(supabase, id);

  if (!session) {
    return backToProgram;
  }

  if (session.completedAt) {
    return (
      <StudyNotice
        title="La sesión ya fue marcada como abordada"
        message="Las sesiones realizadas se conservan en el historial y no se pueden editar."
        href={`/estudio/sesion/${session.id}`}
        linkLabel="Abrir el programa"
      />
    );
  }

  const week = await loadPlanWeekBasic(supabase, session.planWeekId);
  if (!week) {
    return backToProgram;
  }

  const [candidates, people] = await Promise.all([
    loadSessionCandidates(supabase, session.planWeekId, session.planCategory, session.id),
    loadPeopleOptions(supabase),
  ]);

  const sections: SessionFormInitial["sections"] = {};
  for (const section of session.sections) {
    sections[section.type] = {
      body: section.body,
      links: section.links.map((link) => ({ ...link })),
      responsibleId: section.responsibleUserId ?? "",
    };
  }

  const initial: SessionFormInitial = {
    sessionId: session.id,
    topicId: session.topicId,
    scheduledDate: session.scheduledDate,
    scheduledTime: toTimeInputValue(session.scheduledTime),
    scheduledEndTime: toTimeInputValue(session.scheduledEndTime),
    sections,
  };

  return (
    <div className="flex flex-col gap-5">
      <StudyPageHeader
        backHref={`/estudio/sesion/${session.id}`}
        backLabel="Volver al programa"
        eyebrow={`Semana ${session.weekIndex} · ${formatWeekRange(session.weekStart)}`}
        title="Editar sesión"
        description={`${formatMonthLabel(week.monthStart)} · ${getStudyCategoryLabel(session.planCategory)} · ${formatStudyDateTime(session.scheduledDate, session.scheduledTime, session.scheduledEndTime)}`}
      />
      <SessionForm
        mode="edit"
        planWeekId={session.planWeekId}
        weekLabel={`Semana ${session.weekIndex} (${formatWeekRange(session.weekStart)})`}
        monthLabel={formatMonthLabel(week.monthStart)}
        category={session.planCategory}
        defaultDate={week.defaultDate}
        minDate={week.weekStart}
        maxDate={week.weekEnd}
        candidates={candidates.map((topic) => ({
          id: topic.id,
          title: topic.title,
          reference: topic.reference,
        }))}
        people={people}
        initial={initial}
      />
    </div>
  );
}
