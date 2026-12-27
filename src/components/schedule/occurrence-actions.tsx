"use client";

import { useActionState, useState } from "react";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  LoaderCircle,
  MinusCircle,
  Trash2,
  XCircle,
} from "lucide-react";

import { archiveScheduleActivityAction } from "@/app/actions/schedule/archive-activity";
import { assignVariableAction } from "@/app/actions/schedule/assign-variable";
import { moveOccurrenceAction } from "@/app/actions/schedule/move-occurrence";
import { setOccurrenceCompletedAction } from "@/app/actions/schedule/set-completed";
import { setOccurrenceSkippedAction } from "@/app/actions/schedule/set-skipped";
import type { OccurrenceStatus } from "@/lib/schedule/catalog";
import type { ActivityDetailOccurrence } from "@/lib/schedule/data";
import { formatDateLong } from "@/lib/schedule/dates";
import { withOfflineOccurrenceAction } from "@/lib/schedule/offline-action";
import { INITIAL_OCCURRENCE_ACTION_STATE } from "@/lib/schedule/state";

import { scheduleInputClassName, scheduleLabelClassName } from "./form-styles";

const safeSetCompletedAction = withOfflineOccurrenceAction(
  setOccurrenceCompletedAction,
);
const safeSetSkippedAction = withOfflineOccurrenceAction(
  setOccurrenceSkippedAction,
);
const safeMoveOccurrenceAction =
  withOfflineOccurrenceAction(moveOccurrenceAction);
const safeAssignVariableAction =
  withOfflineOccurrenceAction(assignVariableAction);
const safeArchiveActivityAction = withOfflineOccurrenceAction(
  archiveScheduleActivityAction,
);

function getStatusHeadline(occurrence: ActivityDetailOccurrence): string {
  switch (occurrence.status) {
    case "cumplida":
      return occurrence.completedByName
        ? `Hecha por ${occurrence.completedByName}`
        : "Cumplida";
    case "saltada":
      return occurrence.skippedByName
        ? `Saltada por ${occurrence.skippedByName}`
        : "Saltada esta semana";
    case "pendiente":
      return "Pendiente por marcar";
    case "no_cumplida":
      return "No cumplida (cerrada)";
    case "futura":
      return "Programada";
  }
}

const STATUS_ICON_MAP: Record<OccurrenceStatus, typeof Circle> = {
  cumplida: CheckCircle2,
  saltada: MinusCircle,
  pendiente: Circle,
  no_cumplida: XCircle,
  futura: Clock,
};

export function OccurrenceActionsCard({
  activityId,
  kind,
  todayIso,
  canEditActivity,
  occurrence,
  isStudyManaged = false,
}: {
  activityId: string;
  kind: "fija" | "variable";
  todayIso: string;
  canEditActivity: boolean;
  occurrence: ActivityDetailOccurrence | null;
  isStudyManaged?: boolean;
}) {
  const [completeState, completeAction, isCompleting] = useActionState(
    safeSetCompletedAction,
    INITIAL_OCCURRENCE_ACTION_STATE,
  );
  const [skipState, skipAction, isSkipping] = useActionState(
    safeSetSkippedAction,
    INITIAL_OCCURRENCE_ACTION_STATE,
  );
  const [moveState, moveAction, isMoving] = useActionState(
    safeMoveOccurrenceAction,
    INITIAL_OCCURRENCE_ACTION_STATE,
  );
  const [assignState, assignAction, isAssigning] = useActionState(
    safeAssignVariableAction,
    INITIAL_OCCURRENCE_ACTION_STATE,
  );

  const [showMoveForm, setShowMoveForm] = useState(false);
  const [newDate, setNewDate] = useState(
    occurrence && occurrence.scheduledDate >= todayIso
      ? occurrence.scheduledDate
      : todayIso,
  );
  const [assignDate, setAssignDate] = useState(todayIso);

  if (!occurrence) {
    if (kind !== "variable") {
      return null;
    }

    return (
      <section aria-label="Estado de la actividad">
        <article
          style={{ boxShadow: "var(--overlay-shadow-lg)" }}
          className="flex flex-col gap-4 rounded-lg border border-outline bg-surface p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-label text-on-surface-variant">
                Actividad variable
              </span>
              <span className="text-heading-sm text-on-surface">Sin fecha</span>
            </div>
            <CalendarClock
              className="size-6 shrink-0 text-on-surface-variant"
              aria-hidden="true"
            />
          </div>

          {canEditActivity ? (
            <form
              action={assignAction}
              aria-busy={isAssigning}
              className="flex flex-col gap-3 border-t border-outline pt-3"
            >
              <input type="hidden" name="activityId" value={activityId} />
              <input type="hidden" name="redirectToDetail" value="true" />
              <label
                htmlFor="assign-variable-date"
                className={scheduleLabelClassName}
              >
                Asignar una fecha
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="assign-variable-date"
                  name="date"
                  type="date"
                  min={todayIso}
                  required
                  value={assignDate}
                  onChange={(event) => setAssignDate(event.target.value)}
                  disabled={isAssigning}
                  className={`${scheduleInputClassName} tabular-nums`}
                />
                <button
                  type="submit"
                  disabled={isAssigning}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full border border-primary bg-primary px-5 text-body-md text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                >
                  {isAssigning ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="text-body-md">Asignar día</span>
                </button>
              </div>
              {assignState.status === "error" && assignState.message ? (
                <p role="alert" className="text-label text-destructive">
                  {assignState.message}
                </p>
              ) : null}
            </form>
          ) : (
            <p className="text-label text-on-surface-variant">
              Esta actividad está en Pendientes hasta que un editor le asigne un
              día.
            </p>
          )}
        </article>
      </section>
    );
  }

  const StatusIcon = STATUS_ICON_MAP[occurrence.status];
  const dateLabel = formatDateLong(occurrence.scheduledDate);
  const capitalizedDate =
    dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);
  const wasMoved = occurrence.originalDate !== occurrence.scheduledDate;

  const hasAnyAction =
    occurrence.canMarkDone ||
    occurrence.canUnmarkDone ||
    occurrence.canSkip ||
    occurrence.canUnskip ||
    occurrence.canMove;

  const feedbackMessage =
    (completeState.status === "error" && completeState.message) ||
    (skipState.status === "error" && skipState.message) ||
    (moveState.status === "error" && moveState.message) ||
    null;

  return (
    <section aria-label="Estado de esta ocurrencia">
      <article
        style={{ boxShadow: "var(--overlay-shadow-lg)" }}
        className="flex flex-col gap-4 rounded-lg border border-outline bg-surface p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-label text-on-surface-variant tabular-nums">
              {capitalizedDate}
              {wasMoved
                ? ` · Reprogramada (era ${occurrence.originalDate})`
                : ""}
            </span>
            <span className="text-heading-sm text-on-surface">
              {getStatusHeadline(occurrence)}
            </span>
          </div>
          <StatusIcon
            className="mt-1 size-6 shrink-0 text-on-surface"
            aria-hidden="true"
          />
        </div>

        {feedbackMessage ? (
          <p role="alert" className="text-label text-destructive">
            {feedbackMessage}
          </p>
        ) : null}

        {hasAnyAction ? (
          <div className="flex flex-col gap-2.5">
            {occurrence.canMarkDone || occurrence.canUnmarkDone ? (
              <form action={completeAction} aria-busy={isCompleting}>
                <input
                  type="hidden"
                  name="occurrenceId"
                  value={occurrence.id}
                />
                <input type="hidden" name="activityId" value={activityId} />
                <input
                  type="hidden"
                  name="completed"
                  value={occurrence.canMarkDone ? "true" : "false"}
                />
                <button
                  type="submit"
                  disabled={isCompleting}
                  className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-primary px-5 text-body-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
                    occurrence.canMarkDone
                      ? "bg-primary text-on-primary hover:opacity-90"
                      : "bg-surface text-on-surface hover:bg-surface-variant"
                  }`}
                >
                  {isCompleting ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Check className="size-4" aria-hidden="true" />
                  )}
                  <span className="text-body-md">
                    {occurrence.canMarkDone
                      ? "Marcar como hecha"
                      : "Desmarcar como hecha"}
                  </span>
                </button>
              </form>
            ) : null}

            {occurrence.canSkip || occurrence.canUnskip ? (
              <form action={skipAction} aria-busy={isSkipping}>
                <input
                  type="hidden"
                  name="occurrenceId"
                  value={occurrence.id}
                />
                <input type="hidden" name="activityId" value={activityId} />
                <input
                  type="hidden"
                  name="skipped"
                  value={occurrence.canSkip ? "true" : "false"}
                />
                <button
                  type="submit"
                  disabled={isSkipping}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-primary bg-surface px-5 text-body-md text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                >
                  {isSkipping ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="text-body-md">
                    {occurrence.canSkip
                      ? "Saltar esta semana (no castiga)"
                      : "Deshacer salto"}
                  </span>
                </button>
              </form>
            ) : null}

            {occurrence.canMove ? (
              <div className="flex flex-col gap-2 pt-1">
                {!showMoveForm ? (
                  <button
                    type="button"
                    onClick={() => setShowMoveForm(true)}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-outline bg-surface-variant px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <CalendarClock className="size-4" aria-hidden="true" />
                    <span className="text-label">Reprogramar solo esta vez</span>
                  </button>
                ) : (
                  <form
                    action={moveAction}
                    aria-busy={isMoving}
                    className="flex flex-col gap-2.5 rounded-xl bg-surface-variant p-3.5"
                  >
                    <input
                      type="hidden"
                      name="occurrenceId"
                      value={occurrence.id}
                    />
                    <input type="hidden" name="activityId" value={activityId} />
                    <input
                      type="hidden"
                      name="redirectToDetail"
                      value="true"
                    />
                    <label
                      htmlFor="move-occurrence-date"
                      className={scheduleLabelClassName}
                    >
                      Nueva fecha (desde hoy)
                    </label>
                    <input
                      id="move-occurrence-date"
                      name="newDate"
                      type="date"
                      min={todayIso}
                      required
                      value={newDate}
                      onChange={(event) => setNewDate(event.target.value)}
                      disabled={isMoving}
                      className={`${scheduleInputClassName} tabular-nums`}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="submit"
                        disabled={isMoving}
                        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-primary bg-primary px-4 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                      >
                        {isMoving ? (
                          <LoaderCircle
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="text-label">Mover fecha</span>
                      </button>
                      <button
                        type="button"
                        disabled={isMoving}
                        onClick={() => setShowMoveForm(false)}
                        className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <span className="text-label">Cancelar</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-label text-on-surface-variant">
            {isStudyManaged
              ? occurrence.status === "cumplida"
                ? "Sesión marcada como abordada desde el Estudio bíblico."
                : "La fecha, el horario y el estado de esta sesión se gestionan desde su programa de Estudio bíblico."
              : occurrence.status === "no_cumplida"
                ? "El plazo de 7 días venció y esta ocurrencia quedó cerrada."
                : occurrence.status === "futura"
                  ? "Podrás marcarla como hecha cuando llegue su fecha programada."
                  : "No tienes acciones disponibles para esta ocurrencia."}
          </p>
        )}
      </article>
    </section>
  );
}

export function ArchiveActivitySection({
  activityId,
  createdLabel,
}: {
  activityId: string;
  createdLabel: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [state, formAction, isPending] = useActionState(
    safeArchiveActivityAction,
    INITIAL_OCCURRENCE_ACTION_STATE,
  );

  return (
    <section
      aria-label="Acciones de la actividad"
      className="flex flex-col gap-3 border-t border-outline pt-4"
    >
      {!confirming ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-label text-on-surface-variant">
            {createdLabel}
          </span>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-label text-destructive hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            <span className="text-label">Eliminar actividad</span>
          </button>
        </div>
      ) : (
        <form
          action={formAction}
          aria-busy={isPending}
          className="flex flex-col gap-3 rounded-xl bg-surface-variant p-4"
        >
          <input type="hidden" name="activityId" value={activityId} />
          <p className="text-body-md text-pretty text-on-surface">
            ¿Eliminar esta actividad de las próximas semanas? El historial
            anterior se conservará en el mapa de calor.
          </p>
          {state.status === "error" && state.message ? (
            <p role="alert" className="text-label text-destructive">
              {state.message}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-primary bg-primary px-4 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              {isPending ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              <span className="text-label">Sí, eliminar</span>
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setConfirming(false)}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-label">Cancelar</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
