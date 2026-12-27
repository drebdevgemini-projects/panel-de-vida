"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  LoaderCircle,
  MinusCircle,
  Repeat,
  XCircle,
} from "lucide-react";

import { setOccurrenceCompletedAction } from "@/app/actions/schedule/set-completed";
import {
  OCCURRENCE_STATUS_LABELS,
  getActivityKindLabel,
} from "@/lib/schedule/catalog";
import type { TodayOccurrenceItem } from "@/lib/schedule/data";
import { formatTimeRangeLabel } from "@/lib/schedule/dates";
import { withOfflineOccurrenceAction } from "@/lib/schedule/offline-action";
import { INITIAL_OCCURRENCE_ACTION_STATE } from "@/lib/schedule/state";

const safeSetCompletedAction = withOfflineOccurrenceAction(
  setOccurrenceCompletedAction,
);

function TodayOccurrenceRow({
  item,
  canViewStudy,
}: {
  item: TodayOccurrenceItem;
  canViewStudy: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    safeSetCompletedAction,
    INITIAL_OCCURRENCE_ACTION_STATE,
  );

  const isStudy = item.studySessionId !== null;
  const kindLabel = isStudy
    ? "Estudio bíblico"
    : getActivityKindLabel(item.kind);
  const timeLabel = formatTimeRangeLabel(item.time, item.durationMinutes);
  const assigneesLabel =
    item.assignees.map((assignee) => assignee.displayName).join(", ") ||
    "Sin responsable";
  const statusLabel = OCCURRENCE_STATUS_LABELS[item.status];
  const KindIcon = isStudy
    ? BookOpen
    : item.kind === "fija"
      ? Repeat
      : Calendar;

  const canToggle = item.canMarkDone || item.canUnmarkDone;
  const nextCompleted = item.canMarkDone ? "true" : "false";

  const surfaceClass =
    item.kind === "fija"
      ? "bg-occurrence-fixed border border-occurrence-fixed-border"
      : "bg-occurrence-variable border border-occurrence-variable-border border-l-2 border-l-occurrence-variable-accent";

  return (
    <li className="flex flex-col gap-1.5">
      <div
        className={`flex items-center justify-between gap-3 rounded-xl p-4 ${surfaceClass}`}
      >
        <Link
          href={`/horario/${item.activityId}?fecha=${encodeURIComponent(item.scheduled_date)}`}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span
            aria-hidden="true"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-on-surface"
          >
            <KindIcon className="size-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span
              className={`text-body-md text-on-surface ${
                item.status === "cumplida" ? "line-through" : ""
              }`}
            >
              {item.title}
            </span>
            <span className="text-label text-on-surface-variant tabular-nums">
              {timeLabel} · {kindLabel} · {assigneesLabel}
            </span>
          </span>
        </Link>

        {isStudy && item.studySessionId && canViewStudy ? (
          <Link
            href={`/estudio/sesion/${item.studySessionId}`}
            prefetch={false}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-full border border-primary bg-surface px-3.5 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {item.status === "cumplida" ? (
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            ) : null}
            <span className="text-label">
              {item.status === "cumplida" ? "Abordada" : "Programa →"}
            </span>
          </Link>
        ) : canToggle ? (
          <form action={formAction} aria-busy={isPending} className="shrink-0">
            <input type="hidden" name="occurrenceId" value={item.id} />
            <input type="hidden" name="activityId" value={item.activityId} />
            <input type="hidden" name="completed" value={nextCompleted} />
            <button
              type="submit"
              disabled={isPending}
              aria-label={
                item.canMarkDone
                  ? `Marcar ${item.title} como hecha`
                  : `Desmarcar ${item.title}`
              }
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3.5 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
                item.status === "cumplida"
                  ? "border border-primary bg-surface text-on-surface hover:bg-surface-variant"
                  : "border border-primary bg-primary text-on-primary hover:opacity-90"
              }`}
            >
              {isPending ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : item.status === "cumplida" ? (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              ) : (
                <Circle className="size-4" aria-hidden="true" />
              )}
              <span className="text-label">
                {item.status === "cumplida" ? "Cumplida" : "Marcar hecha"}
              </span>
            </button>
          </form>
        ) : (
          <span className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-surface px-3 text-label text-on-surface-variant">
            {item.status === "cumplida" ? (
              <CheckCircle2 className="size-4" aria-hidden="true" />
            ) : item.status === "saltada" ? (
              <MinusCircle className="size-4" aria-hidden="true" />
            ) : item.status === "no_cumplida" ? (
              <XCircle className="size-4" aria-hidden="true" />
            ) : (
              <Circle className="size-4" aria-hidden="true" />
            )}
            <span className="text-label">{statusLabel}</span>
          </span>
        )}
      </div>

      {state.status === "error" && state.message ? (
        <p role="alert" className="px-2 text-label text-destructive">
          {state.message}
        </p>
      ) : null}
    </li>
  );
}

export function TodayActivitiesSection({
  items,
  canViewStudy = false,
}: {
  items: readonly TodayOccurrenceItem[];
  canViewStudy?: boolean;
}) {
  return (
    <section
      aria-labelledby="hoy-actividades-titulo"
      className="flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="hoy-actividades-titulo"
          className="text-body-lg text-on-surface"
        >
          Actividades de hoy
        </h2>
        <Link
          href="/horario"
          prefetch={false}
          className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-label text-on-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="text-label">Ver semana →</span>
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-card-neutral p-5">
          <p className="text-body-md text-on-surface-variant">
            Sin actividades para hoy.
          </p>
          <Link
            href="/horario/pendientes"
            prefetch={false}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-surface px-3.5 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="text-label">Pendientes</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((item) => (
            <TodayOccurrenceRow
              key={item.id}
              item={item}
              canViewStudy={canViewStudy}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
