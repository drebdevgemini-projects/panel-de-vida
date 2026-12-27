"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { ClipboardList, LoaderCircle } from "lucide-react";

import { assignVariableAction } from "@/app/actions/schedule/assign-variable";
import { moveOccurrenceAction } from "@/app/actions/schedule/move-occurrence";
import { getActivityKindLabel } from "@/lib/schedule/catalog";
import type {
  PendingOverdueItem,
  PendingScheduleData,
  PendingUnscheduledItem,
} from "@/lib/schedule/data";
import { formatTimeRangeLabel } from "@/lib/schedule/dates";
import { withOfflineOccurrenceAction } from "@/lib/schedule/offline-action";
import { INITIAL_OCCURRENCE_ACTION_STATE } from "@/lib/schedule/state";
import { formatPreviousWeekSummaryText } from "@/lib/schedule/views";

const safeMoveOccurrenceAction =
  withOfflineOccurrenceAction(moveOccurrenceAction);
const safeAssignVariableAction =
  withOfflineOccurrenceAction(assignVariableAction);

function formatCountLabel(count: number): string {
  return count === 1 ? "1 actividad" : `${count} actividades`;
}

function OverdueItemCard({
  item,
  selectedTargetIso,
  selectedTargetLabel,
  canEditSchedule,
}: {
  item: PendingOverdueItem;
  selectedTargetIso: string;
  selectedTargetLabel: string;
  canEditSchedule: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    safeMoveOccurrenceAction,
    INITIAL_OCCURRENCE_ACTION_STATE,
  );

  const assigneesText =
    item.assignees.map((assignee) => assignee.displayName).join(", ") ||
    "Sin responsable";
  const isStudy = item.studySessionId !== null;
  const kindLabel = isStudy
    ? "Estudio bíblico"
    : getActivityKindLabel(item.kind);
  const alreadyOnDay = item.occupiedTargetDates.includes(selectedTargetIso);

  return (
    <li className="flex flex-col gap-1.5">
      <article className="flex items-center justify-between gap-3 rounded-xl bg-card-neutral p-4">
        <Link
          href={`/horario/${item.activityId}?fecha=${encodeURIComponent(item.scheduledDate)}`}
          className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="text-body-md text-on-surface">{item.title}</span>
          <span className="text-label text-on-surface-variant tabular-nums">
            Venció {item.dueLabel} · {kindLabel} · {assigneesText}
          </span>
        </Link>

        {isStudy && item.studySessionId ? (
          <Link
            href={`/estudio/sesion/${item.studySessionId}`}
            prefetch={false}
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="text-label">Ver estudio</span>
          </Link>
        ) : canEditSchedule ? (
          <form action={formAction} aria-busy={isPending} className="shrink-0">
            <input
              type="hidden"
              name="occurrenceId"
              value={item.occurrenceId}
            />
            <input type="hidden" name="activityId" value={item.activityId} />
            <input type="hidden" name="newDate" value={selectedTargetIso} />
            <button
              type="submit"
              disabled={isPending || alreadyOnDay}
              aria-label={`Pasar ${item.title} a ${selectedTargetLabel}`}
              title={
                alreadyOnDay
                  ? "Esa actividad ya tiene una ocurrencia en el día seleccionado"
                  : `Pasar a ${selectedTargetLabel}`
              }
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:border-outline disabled:text-disabled-ink disabled:opacity-60"
            >
              {isPending ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              <span className="text-label">
                {alreadyOnDay ? "Ocupado" : "Pasar"}
              </span>
            </button>
          </form>
        ) : null}
      </article>

      {state.status === "error" && state.message ? (
        <p role="alert" className="px-2 text-label text-destructive">
          {state.message}
        </p>
      ) : null}
    </li>
  );
}

function UnscheduledItemCard({
  item,
  selectedTargetIso,
  selectedTargetLabel,
  canEditSchedule,
}: {
  item: PendingUnscheduledItem;
  selectedTargetIso: string;
  selectedTargetLabel: string;
  canEditSchedule: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    safeAssignVariableAction,
    INITIAL_OCCURRENCE_ACTION_STATE,
  );

  const assigneesText =
    item.assignees.map((assignee) => assignee.displayName).join(", ") ||
    "Sin responsable";
  const timeLabel = formatTimeRangeLabel(item.time, item.durationMinutes);

  return (
    <li className="flex flex-col gap-1.5">
      <article className="flex items-center justify-between gap-3 rounded-xl border border-outline bg-surface p-4">
        <Link
          href={`/horario/${item.activityId}`}
          className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="text-body-md text-on-surface">{item.title}</span>
          <span className="text-label text-on-surface-variant tabular-nums">
            Variable · {timeLabel} · {assigneesText}
          </span>
        </Link>

        {canEditSchedule ? (
          <form action={formAction} aria-busy={isPending} className="shrink-0">
            <input type="hidden" name="activityId" value={item.activityId} />
            <input type="hidden" name="date" value={selectedTargetIso} />
            <button
              type="submit"
              disabled={isPending}
              aria-label={`Pasar ${item.title} a ${selectedTargetLabel}`}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              {isPending ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              <span className="text-label">Pasar</span>
            </button>
          </form>
        ) : null}
      </article>

      {state.status === "error" && state.message ? (
        <p role="alert" className="px-2 text-label text-destructive">
          {state.message}
        </p>
      ) : null}
    </li>
  );
}

export function PendingList({
  data,
  canEditSchedule,
}: {
  data: PendingScheduleData;
  canEditSchedule: boolean;
}) {
  const [selectedTargetIso, setSelectedTargetIso] = useState(
    data.targetDays[0]?.dateIso ?? data.todayIso,
  );

  const selectedDay =
    data.targetDays.find((day) => day.dateIso === selectedTargetIso) ??
    data.targetDays[0];
  const selectedTargetLabel = selectedDay?.label ?? selectedTargetIso;
  const hasAnyPending =
    data.overdueItems.length > 0 || data.unscheduledItems.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Resumen semanal">
        <article
          style={{ boxShadow: "var(--overlay-shadow-lg)" }}
          className="flex items-center justify-between gap-3 rounded-lg border border-outline bg-surface p-5"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-label text-on-surface-variant tabular-nums">
              Resumen semana anterior ({data.previousWeekSummary.weekLabel} ·{" "}
              {data.previousWeekSummary.rangeLabel})
            </span>
            <span className="text-body-lg text-on-surface tabular-nums">
              {formatPreviousWeekSummaryText(data.previousWeekSummary)}
            </span>
          </div>
          <ClipboardList
            className="size-6 shrink-0 text-on-surface-variant"
            aria-hidden="true"
          />
        </article>
      </section>

      {canEditSchedule && hasAnyPending ? (
        <section
          aria-label="Días disponibles para asignar"
          className="flex flex-col gap-2"
        >
          <span className="text-label text-on-surface-variant">
            Toca un día destino y luego Pasar
          </span>
          <div
            role="group"
            aria-label="Seleccionar día destino"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {data.targetDays.map((day) => {
              const active = day.dateIso === selectedTargetIso;
              return (
                <button
                  key={day.dateIso}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedTargetIso(day.dateIso)}
                  className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-4 text-label tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    active
                      ? "bg-primary text-on-primary"
                      : "bg-surface-variant text-on-surface hover:bg-surface-fog"
                  }`}
                >
                  <span className="text-label">{day.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <section
        aria-labelledby="pendientes-sin-cumplir-titulo"
        className="flex flex-col gap-3"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="pendientes-sin-cumplir-titulo"
            className="text-body-lg text-on-surface"
          >
            Sin cumplir
          </h2>
          <span className="text-label text-on-surface-variant tabular-nums">
            {formatCountLabel(data.overdueItems.length)}
          </span>
        </div>

        {data.overdueItems.length === 0 ? (
          <div className="rounded-xl bg-card-neutral p-5">
            <p className="text-body-md text-pretty text-on-surface-variant">
              No hay actividades vencidas dentro de los últimos 7 días.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {data.overdueItems.map((item) => (
              <OverdueItemCard
                key={item.occurrenceId}
                item={item}
                selectedTargetIso={selectedTargetIso}
                selectedTargetLabel={selectedTargetLabel}
                canEditSchedule={canEditSchedule}
              />
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="pendientes-sin-fecha-titulo"
        className="flex flex-col gap-3"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="pendientes-sin-fecha-titulo"
            className="text-body-lg text-on-surface"
          >
            Sin fecha
          </h2>
          <span className="text-label text-on-surface-variant tabular-nums">
            {formatCountLabel(data.unscheduledItems.length)}
          </span>
        </div>

        {data.unscheduledItems.length === 0 ? (
          <div className="rounded-xl bg-card-neutral p-5">
            <p className="text-body-md text-pretty text-on-surface-variant">
              No hay actividades variables pendientes de asignar fecha.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {data.unscheduledItems.map((item) => (
              <UnscheduledItemCard
                key={item.activityId}
                item={item}
                selectedTargetIso={selectedTargetIso}
                selectedTargetLabel={selectedTargetLabel}
                canEditSchedule={canEditSchedule}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
