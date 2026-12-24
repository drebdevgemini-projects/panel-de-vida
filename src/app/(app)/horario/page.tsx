import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { CircleAlert, Plus } from "lucide-react";

import { ConflictNotice } from "@/components/schedule/conflict-notice";
import { ModuleTabs } from "@/components/schedule/module-tabs";
import { OccurrenceCard } from "@/components/schedule/occurrence-card";
import { ScheduleHeader } from "@/components/schedule/schedule-header";
import { ScheduleSkeleton } from "@/components/schedule/schedule-skeleton";
import {
  WeekControls,
  type ScheduleViewMode,
} from "@/components/schedule/week-controls";
import { getWeekdayLabel } from "@/lib/schedule/catalog";
import { loadWeekSchedule } from "@/lib/schedule/data";
import {
  formatDayMonth,
  formatWeekRange,
  getBogotaTodayIso,
  getWeekDays,
  isValidIsoDate,
  normalizeWeekParam,
} from "@/lib/schedule/dates";
import { requireSchedulePage } from "@/lib/schedule/page-access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Horario semanal",
};

type HorarioPageProps = {
  searchParams: Promise<{
    semana?: string | string[];
    vista?: string | string[];
    dia?: string | string[];
    persona?: string | string[];
    aviso?: string | string[];
  }>;
};

const AVISOS: Record<string, string> = {
  "solo-editor":
    "Solo un editor o el administrador puede crear, editar o reprogramar actividades.",
  archivada:
    "Actividad eliminada de las próximas semanas. Su historial anterior se conserva en el mapa.",
  "sin-permiso": "No tienes permiso para realizar esa acción.",
};

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function HorarioPage({ searchParams }: HorarioPageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<ScheduleSkeleton />}>
        <HorarioSemanaContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function HorarioSemanaContent({ searchParams }: HorarioPageProps) {
  const access = await requireSchedulePage("lector");
  await io();

  const todayIso = getBogotaTodayIso();
  const params = await searchParams;

  const mondayIso = normalizeWeekParam(firstValue(params.semana), todayIso);
  const viewMode: ScheduleViewMode =
    firstValue(params.vista) === "dia" ? "dia" : "semana";
  const weekDays = getWeekDays(mondayIso);
  const requestedDay = firstValue(params.dia);
  const defaultDay = weekDays.includes(todayIso) ? todayIso : mondayIso;
  const selectedDayIso =
    requestedDay && isValidIsoDate(requestedDay) && weekDays.includes(requestedDay)
      ? requestedDay
      : defaultDay;

  const personParam = firstValue(params.persona) ?? null;
  const avisoKey = firstValue(params.aviso);
  const aviso = avisoKey ? (AVISOS[avisoKey] ?? null) : null;

  const supabase = await createClient();
  const week = await loadWeekSchedule({
    supabase,
    mondayIso,
    todayIso,
    personId: personParam,
  });

  const visibleGroups =
    viewMode === "dia"
      ? week.dayGroups.filter((group) => group.dateIso === selectedDayIso)
      : week.dayGroups.filter((group) => group.occurrences.length > 0);

  const visibleConflicts =
    viewMode === "dia"
      ? week.conflicts.filter((conflict) => conflict.date === selectedDayIso)
      : week.conflicts;

  return (
    <>
      <div className="flex flex-col gap-3">
        <ScheduleHeader
          title="Horario semanal"
          subtitle={formatWeekRange(mondayIso)}
          canCreate={access.canEditSchedule}
        />
        <ModuleTabs active="semana" weekParam={mondayIso} />
      </div>

      {aviso ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-on-surface"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{aviso}</p>
        </div>
      ) : null}

      <WeekControls
        mondayIso={mondayIso}
        todayIso={todayIso}
        viewMode={viewMode}
        selectedDayIso={selectedDayIso}
        selectedPersonId={week.selectedPersonId}
        peopleOptions={week.peopleOptions}
      />

      <ConflictNotice conflicts={visibleConflicts} />

      {visibleGroups.length === 0 ||
      visibleGroups.every((group) => group.occurrences.length === 0) ? (
        <section
          aria-label="Sin actividades"
          className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5"
        >
          <h2 className="text-body-lg text-on-surface">
            {viewMode === "dia"
              ? "Sin actividades para este día"
              : week.selectedPersonId
                ? "Sin actividades para esta persona en la semana"
                : "Sin actividades programadas en esta semana"}
          </h2>
          <p className="text-body-md text-pretty text-on-surface-variant">
            {week.selectedPersonId
              ? "Prueba cambiando el filtro a Todos o consulta otra semana."
              : access.canEditSchedule
                ? "Agrega una actividad fija o variable, o revisa Pendientes para asignar un día."
                : "Cuando un editor programe actividades para esta semana, aparecerán aquí."}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {week.selectedPersonId ? (
              <Link
                href={`/horario?semana=${encodeURIComponent(mondayIso)}${
                  viewMode === "dia"
                    ? `&vista=dia&dia=${encodeURIComponent(selectedDayIso)}`
                    : ""
                }`}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="text-label">Ver todos</span>
              </Link>
            ) : null}
            {access.canEditSchedule ? (
              <Link
                href="/horario/nueva"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-primary bg-primary px-4 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Plus className="size-4" aria-hidden="true" />
                <span className="text-label">Nueva actividad</span>
              </Link>
            ) : null}
          </div>
        </section>
      ) : (
        <section
          aria-label="Actividades por día"
          className="flex flex-col gap-5"
        >
          {visibleGroups.map((group) => {
            const dayTitle = `${getWeekdayLabel(group.weekday)} ${formatDayMonth(
              group.dateIso,
            )}${group.dateIso === todayIso ? " · Hoy" : ""}`;

            return (
              <div key={group.dateIso} className="flex flex-col gap-2.5">
                <h2 className="text-body-lg text-on-surface tabular-nums">
                  {dayTitle}
                </h2>
                <div className="flex flex-col gap-2">
                  {group.occurrences.map((occ) => (
                    <OccurrenceCard
                      key={occ.id}
                      occurrence={occ}
                      todayIso={todayIso}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}
