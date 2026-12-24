import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight, Repeat } from "lucide-react";

import { getWeekdayShortLabel } from "@/lib/schedule/catalog";
import type { SchedulePersonFilterOption } from "@/lib/schedule/data";
import {
  getIsoWeekday,
  getMondayOfWeekIso,
  getNextWeekIso,
  getPreviousWeekIso,
  getWeekDays,
} from "@/lib/schedule/dates";

export type ScheduleViewMode = "semana" | "dia";

function buildWeekUrl({
  semana,
  vista,
  dia,
  persona,
}: {
  semana: string;
  vista: ScheduleViewMode;
  dia?: string | null;
  persona?: string | null;
}): string {
  const params = new URLSearchParams();
  params.set("semana", semana);
  if (vista === "dia") {
    params.set("vista", "dia");
    if (dia) {
      params.set("dia", dia);
    }
  }
  if (persona) {
    params.set("persona", persona);
  }
  return `/horario?${params.toString()}`;
}

export function WeekControls({
  mondayIso,
  todayIso,
  viewMode,
  selectedDayIso,
  selectedPersonId,
  peopleOptions,
}: {
  mondayIso: string;
  todayIso: string;
  viewMode: ScheduleViewMode;
  selectedDayIso: string;
  selectedPersonId: string | null;
  peopleOptions: readonly SchedulePersonFilterOption[];
}) {
  const prevWeek = getPreviousWeekIso(mondayIso);
  const nextWeek = getNextWeekIso(mondayIso);
  const currentMonday = getMondayOfWeekIso(todayIso);
  const isCurrentWeek = mondayIso === currentMonday;
  const weekDays = getWeekDays(mondayIso);

  return (
    <section aria-label="Controles de la semana" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5">
          <Link
            href={buildWeekUrl({
              semana: prevWeek,
              vista: viewMode,
              dia: viewMode === "dia" ? prevWeek : null,
              persona: selectedPersonId,
            })}
            aria-label="Semana anterior"
            className="inline-flex size-11 items-center justify-center rounded-full bg-surface-variant text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </Link>
          <Link
            href={buildWeekUrl({
              semana: nextWeek,
              vista: viewMode,
              dia: viewMode === "dia" ? nextWeek : null,
              persona: selectedPersonId,
            })}
            aria-label="Semana siguiente"
            className="inline-flex size-11 items-center justify-center rounded-full bg-surface-variant text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </Link>
          {!isCurrentWeek ? (
            <Link
              href={buildWeekUrl({
                semana: currentMonday,
                vista: viewMode,
                dia: viewMode === "dia" ? todayIso : null,
                persona: selectedPersonId,
              })}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-outline bg-surface px-3.5 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-label">Semana actual</span>
            </Link>
          ) : null}
        </div>

        <div
          role="group"
          aria-label="Vista por semana o día"
          className="inline-flex rounded-full border border-outline p-1"
        >
          <Link
            href={buildWeekUrl({
              semana: mondayIso,
              vista: "semana",
              persona: selectedPersonId,
            })}
            aria-current={viewMode === "semana" ? "true" : undefined}
            className={`inline-flex min-h-11 items-center justify-center rounded-full px-3.5 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              viewMode === "semana"
                ? "bg-primary text-on-primary"
                : "bg-transparent text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className="text-label">Semana</span>
          </Link>
          <Link
            href={buildWeekUrl({
              semana: mondayIso,
              vista: "dia",
              dia: selectedDayIso,
              persona: selectedPersonId,
            })}
            aria-current={viewMode === "dia" ? "true" : undefined}
            className={`inline-flex min-h-11 items-center justify-center rounded-full px-3.5 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              viewMode === "dia"
                ? "bg-primary text-on-primary"
                : "bg-transparent text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className="text-label">Día</span>
          </Link>
        </div>
      </div>

      {viewMode === "dia" ? (
        <div
          role="group"
          aria-label="Elegir día de la semana"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {weekDays.map((dayIso) => {
            const weekday = getIsoWeekday(dayIso);
            const dayNum = Number(dayIso.slice(8, 10));
            const active = dayIso === selectedDayIso;
            return (
              <Link
                key={dayIso}
                href={buildWeekUrl({
                  semana: mondayIso,
                  vista: "dia",
                  dia: dayIso,
                  persona: selectedPersonId,
                })}
                aria-current={active ? "true" : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-3.5 text-label tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active
                    ? "bg-primary text-on-primary"
                    : "bg-surface-variant text-on-surface hover:bg-surface-fog"
                }`}
              >
                <span className="text-label">
                  {getWeekdayShortLabel(weekday)} {dayNum}
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}

      {peopleOptions.length > 0 || selectedPersonId ? (
        <div
          role="group"
          aria-label="Filtrar por persona"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          <Link
            href={buildWeekUrl({
              semana: mondayIso,
              vista: viewMode,
              dia: viewMode === "dia" ? selectedDayIso : null,
              persona: null,
            })}
            aria-current={selectedPersonId === null ? "true" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-4 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              selectedPersonId === null
                ? "bg-primary text-on-primary"
                : "bg-surface-variant text-on-surface hover:bg-surface-fog"
            }`}
          >
            <span className="text-label">Todos</span>
          </Link>
          {peopleOptions.map((person) => {
            const active = selectedPersonId === person.id;
            return (
              <Link
                key={person.id}
                href={buildWeekUrl({
                  semana: mondayIso,
                  vista: viewMode,
                  dia: viewMode === "dia" ? selectedDayIso : null,
                  persona: person.id,
                })}
                aria-current={active ? "true" : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-4 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active
                    ? "bg-primary text-on-primary"
                    : "bg-surface-variant text-on-surface hover:bg-surface-fog"
                }`}
              >
                <span className="text-label">{person.displayName}</span>
              </Link>
            );
          })}
        </div>
      ) : null}

      <div
        aria-label="Leyenda de tipos de actividad"
        className="flex flex-wrap items-center gap-x-4 gap-y-1.5"
      >
        <span className="inline-flex items-center gap-1.5 text-label text-on-surface-variant">
          <span
            aria-hidden="true"
            className="inline-flex size-5 items-center justify-center rounded-sm border border-occurrence-fixed-border bg-occurrence-fixed text-on-surface"
          >
            <Repeat className="size-3.5" />
          </span>
          <span className="text-label">Fija (se repite)</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-label text-on-surface-variant">
          <span
            aria-hidden="true"
            className="inline-flex size-5 items-center justify-center rounded-sm border border-occurrence-variable-border bg-occurrence-variable text-on-surface"
          >
            <Calendar className="size-3.5" />
          </span>
          <span className="text-label">Variable (una fecha)</span>
        </span>
      </div>
    </section>
  );
}
