import type { Metadata } from "next";
import { Suspense } from "react";

import { StudyNotice } from "@/components/study/notice";
import { StudyPageHeader } from "@/components/study/page-header";
import { SessionForm } from "@/components/study/session-form";
import { StudySkeleton } from "@/components/study/study-skeleton";
import { createClient } from "@/lib/supabase/server";
import { getStudyCategoryLabel } from "@/lib/study/catalog";
import { loadPeopleOptions, loadPlanWeekBasic, loadSessionCandidates } from "@/lib/study/data";
import { formatMonthLabel, formatWeekRange } from "@/lib/study/dates";
import { requireStudyPage } from "@/lib/study/page-access";
import { isValidUuid } from "@/lib/study/validators";

export const metadata: Metadata = {
  title: "Armar sesión",
};

type NuevaSesionPageProps = {
  searchParams: Promise<{ semana?: string | string[] }>;
};

export default function NuevaSesionPage({ searchParams }: NuevaSesionPageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <StudyPageHeader
        backHref="/estudio?tab=programa"
        backLabel="Volver al plan del mes"
        eyebrow="Plan del mes"
        title="Armar sesión"
        description="Elige un tema de la categoría de la semana, define la fecha y completa al menos una sección del programa."
      />
      <Suspense
        fallback={<StudySkeleton message="Cargando la semana del plan…" />}
      >
        <NuevaSesionContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function NuevaSesionContent({ searchParams }: NuevaSesionPageProps) {
  await requireStudyPage("admin");
  const params = await searchParams;
  const rawWeekId = Array.isArray(params.semana)
    ? params.semana[0]
    : params.semana;

  if (!rawWeekId || !isValidUuid(rawWeekId)) {
    return (
      <StudyNotice
        title="Elige una semana del plan"
        message="Entra desde el plan del mes para armar una sesión en una de sus semanas."
        href="/estudio?tab=programa"
        linkLabel="Ver el plan del mes"
      />
    );
  }

  const supabase = await createClient();
  const week = await loadPlanWeekBasic(supabase, rawWeekId);

  if (!week) {
    return (
      <StudyNotice
        title="La semana del plan ya no está disponible"
        message="Puede que el plan del mes se haya regenerado. Vuelve al plan para elegir otra semana."
        href="/estudio?tab=programa"
        linkLabel="Ver el plan del mes"
      />
    );
  }

  if (week.sessionId) {
    return (
      <StudyNotice
        title="Esta semana ya tiene una sesión armada"
        message="Edita la sesión existente o elige otra semana libre del plan."
        href={`/estudio/sesion/${week.sessionId}/editar`}
        linkLabel="Editar sesión existente"
      />
    );
  }

  const categoryLabel = getStudyCategoryLabel(week.category);
  const [candidates, people] = await Promise.all([
    loadSessionCandidates(supabase, week.id, week.category),
    loadPeopleOptions(supabase),
  ]);

  if (candidates.length === 0) {
    return (
      <StudyNotice
        title={`No hay temas disponibles de ${categoryLabel}`}
        message="Agrega un tema de esta categoría en la biblioteca antes de armar la sesión."
        href={`/estudio/temas/nuevo?categoria=${week.category}`}
        linkLabel={`Agregar tema de ${categoryLabel}`}
      />
    );
  }

  return (
    <SessionForm
      mode="create"
      planWeekId={week.id}
      weekLabel={`Semana ${week.weekIndex} (${formatWeekRange(week.weekStart)})`}
      monthLabel={formatMonthLabel(week.monthStart)}
      category={week.category}
      defaultDate={week.defaultDate}
      minDate={week.weekStart}
      maxDate={week.weekEnd}
      candidates={candidates.map((topic) => ({
        id: topic.id,
        title: topic.title,
        reference: topic.reference,
      }))}
      people={people}
    />
  );
}
