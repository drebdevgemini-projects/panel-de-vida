"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Repeat,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";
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

const ICON_LINK_CLASS = cn(
  buttonVariants({ variant: "secondary", size: "icon" }),
  "bg-surface-variant text-on-surface hover:bg-outline",
);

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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const prevWeek = getPreviousWeekIso(mondayIso);
  const nextWeek = getNextWeekIso(mondayIso);
  const currentMonday = getMondayOfWeekIso(todayIso);
  const isCurrentWeek = mondayIso === currentMonday;
  const weekDays = getWeekDays(mondayIso);
  const hasActivePersonFilter = selectedPersonId !== null;

  return (
    <section
      aria-label="Controles de la semana"
      className="flex flex-col gap-2.5"
    >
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
            className={ICON_LINK_CLASS}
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
            className={ICON_LINK_CLASS}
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
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "border-primary bg-surface px-3.5 text-on-surface hover:bg-surface-variant hover:text-on-surface",
              )}
            >
              <span>Semana actual</span>
            </Link>
          ) : null}
        </div>

        <div
          role="group"
          aria-label="Vista por semana o día"
          className="inline-flex rounded-full bg-surface-variant p-1"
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

      <div className="flex flex-col gap-2">
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="horario-filtros"
          onClick={() => setFiltersOpen((open) => !open)}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "w-fit gap-2 border-outline bg-surface text-on-surface hover:bg-surface-variant hover:text-on-surface",
          )}
        >
          <SlidersHorizontal className="size-4 shrink-0" aria-hidden="true" />
          <span>Filtros</span>
          {hasActivePersonFilter ? (
            <>
              <span
                className="size-2 shrink-0 rounded-full bg-current"
                aria-hidden="true"
              />
              <span className="sr-only">(filtro de persona activo)</span>
            </>
          ) : null}
          <ChevronDown
            className={cn(
              "size-4 shrink-0 transition-transform",
              filtersOpen && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>

        {filtersOpen ? (
          <div
            id="horario-filtros"
            className="flex flex-col gap-3 rounded-xl border border-outline bg-surface-fog p-3"
          >
            {peopleOptions.length > 0 || selectedPersonId ? (
              <div
                role="group"
                aria-label="Filtrar por persona"
                className="flex flex-col gap-2"
              >
                <span className="text-label font-medium text-on-surface">
                  Persona
                </span>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <Link
                    href={buildWeekUrl({
                      semana: mondayIso,
                      vista: viewMode,
                      dia: viewMode === "dia" ? selectedDayIso : null,
                      persona: null,
                    })}
                    aria-current={
                      selectedPersonId === null ? "true" : undefined
                    }
                    onClick={() => setFiltersOpen(false)}
                    className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-4 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      selectedPersonId === null
                        ? "bg-primary text-on-primary"
                        : "bg-surface-variant text-on-surface hover:bg-surface"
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
                        onClick={() => setFiltersOpen(false)}
                        className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-4 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                          active
                            ? "bg-primary text-on-primary"
                            : "bg-surface-variant text-on-surface hover:bg-surface"
                        }`}
                      >
                        <span className="text-label">{person.displayName}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div
              aria-label="Leyenda de tipos de actividad"
              className="flex flex-col gap-2"
            >
              <span className="text-label font-medium text-on-surface">
                Leyenda
              </span>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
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
                    className="inline-flex size-5 items-center justify-center rounded-sm border border-occurrence-variable-border border-l-2 border-l-occurrence-variable-accent bg-occurrence-variable text-on-surface"
                  >
                    <Calendar className="size-3.5" />
                  </span>
                  <span className="text-label">Variable (una fecha)</span>
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
