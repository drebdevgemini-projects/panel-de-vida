"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { CircleAlert, LoaderCircle } from "lucide-react";

import { createScheduleActivityAction } from "@/app/actions/schedule/create-activity";
import { updateScheduleActivityAction } from "@/app/actions/schedule/update-activity";
import { useCreateFormResetKey } from "@/lib/app/use-reset-on-revisit";
import {
  SCHEDULE_WEEKDAYS,
  getDurationLabel,
  getWeekdayShortLabel,
  type ScheduleActivityKind,
} from "@/lib/schedule/catalog";
import type { ActivityFormContext } from "@/lib/schedule/data";
import {
  computeDurationMinutesFromRange,
  formatDateShort,
} from "@/lib/schedule/dates";
import { withOfflineActivityFormAction } from "@/lib/schedule/offline-action";
import { INITIAL_ACTIVITY_FORM_STATE } from "@/lib/schedule/state";
import { previewDraftConflicts } from "@/lib/schedule/views";

import { ConflictNotice } from "./conflict-notice";
import {
  scheduleFieldErrorClassName,
  scheduleInputClassName,
  scheduleLabelClassName,
  scheduleTextareaClassName,
} from "./form-styles";

export function ActivityForm(props: {
  mode: "create" | "edit";
  context: ActivityFormContext;
  cancelHref: string;
}) {
  const { formKey } = useCreateFormResetKey(props.mode === "create");
  return (
    <ActivityFormInner
      key={`${props.mode}:${props.context.initialValues?.activityId ?? "new"}:${formKey}`}
      {...props}
    />
  );
}

function ActivityFormInner({
  mode,
  context,
  cancelHref,
}: {
  mode: "create" | "edit";
  context: ActivityFormContext;
  cancelHref: string;
}) {
  const initial = context.initialValues;
  const serverAction = useMemo(
    () =>
      withOfflineActivityFormAction(
        mode === "create"
          ? createScheduleActivityAction
          : updateScheduleActivityAction,
      ),
    [mode],
  );

  const [state, formAction, isPending] = useActionState(
    serverAction,
    INITIAL_ACTIVITY_FORM_STATE,
  );

  const [title, setTitle] = useState(initial?.title ?? "");
  const [kind, setKind] = useState<ScheduleActivityKind>(
    initial?.kind ?? "fija",
  );
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? []);
  const [scheduledDate, setScheduledDate] = useState(
    initial?.scheduledDate ?? "",
  );
  const [noDate, setNoDate] = useState<boolean>(initial?.noDate ?? false);
  const [time, setTime] = useState(initial?.time ?? "");
  const [endTime, setEndTime] = useState(initial?.endTime ?? "");
  const [assigneeIds, setAssigneeIds] = useState<string[]>(
    initial?.assigneeIds ??
      (context.assignableProfiles.length === 1
        ? [context.assignableProfiles[0]!.id]
        : []),
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");

  function toggleWeekday(day: number) {
    setWeekdays((prev) =>
      prev.includes(day)
        ? prev.filter((item) => item !== day)
        : [...prev, day].sort((a, b) => a - b),
    );
  }

  function toggleAssignee(profileId: string) {
    setAssigneeIds((prev) =>
      prev.includes(profileId)
        ? prev.filter((item) => item !== profileId)
        : [...prev, profileId],
    );
  }

  const allAssignableIds = useMemo(
    () => context.assignableProfiles.map((profile) => profile.id),
    [context.assignableProfiles],
  );
  const allSelected =
    allAssignableIds.length > 1 &&
    allAssignableIds.every((id) => assigneeIds.includes(id));

  function toggleAllAssignees() {
    if (allSelected) {
      setAssigneeIds([]);
    } else {
      setAssigneeIds(allAssignableIds);
    }
  }

  const selectedWeekdaysSummary =
    weekdays.length > 0
      ? weekdays.map((day) => getWeekdayShortLabel(day)).join(", ")
      : "Ningún día elegido";

  const selectedAssigneesForPreview = useMemo(() => {
    const byId = new Map(
      context.assignableProfiles.map((profile) => [
        profile.id,
        profile.display_name,
      ]),
    );
    return assigneeIds
      .map((id) => {
        const displayName = byId.get(id);
        return displayName ? { profileId: id, displayName } : null;
      })
      .filter(
        (item): item is { profileId: string; displayName: string } =>
          item !== null,
      );
  }, [assigneeIds, context.assignableProfiles]);

  const computedDurationMinutes = useMemo(
    () => computeDurationMinutesFromRange(time, endTime),
    [time, endTime],
  );

  const timeRangeClientHint = useMemo(() => {
    if (!endTime) {
      return null;
    }
    if (!time) {
      return "Indica también la hora de inicio.";
    }
    if (computedDurationMinutes === null) {
      return "La hora de fin debe ser posterior a la hora de inicio.";
    }
    return `Duración: ${getDurationLabel(computedDurationMinutes)}`;
  }, [time, endTime, computedDurationMinutes]);

  const draftConflicts = useMemo(
    () =>
      previewDraftConflicts({
        draft: {
          title,
          kind,
          weekdays,
          scheduledDate,
          noDate,
          time,
          durationMinutes: computedDurationMinutes,
          assignees: selectedAssigneesForPreview,
        },
        weekMondayIso: context.currentWeekMondayIso,
        effectiveStartIso:
          mode === "edit" ? context.effectiveFixedEditDate : context.todayIso,
        existingOccurrences: context.weekOccurrencesForPreview,
        existingAssignees: context.weekAssigneesForPreview,
      }),
    [
      title,
      kind,
      weekdays,
      scheduledDate,
      noDate,
      time,
      computedDurationMinutes,
      selectedAssigneesForPreview,
      context.currentWeekMondayIso,
      context.effectiveFixedEditDate,
      context.todayIso,
      context.weekOccurrencesForPreview,
      context.weekAssigneesForPreview,
      mode,
    ],
  );

  const forwardEditHint =
    mode === "edit"
      ? context.effectiveFixedEditDate > context.todayIso
        ? `La ocurrencia de hoy ya fue marcada; se conservará y los cambios regirán desde mañana (${formatDateShort(context.effectiveFixedEditDate)}).`
        : "Al editar una serie fija, los cambios solo aplican desde hoy hacia adelante y conservan el historial anterior."
      : "La actividad fija empezará a repetirse desde hoy en los días elegidos.";

  return (
    <form
      action={formAction}
      aria-busy={isPending}
      className="flex flex-col gap-5"
    >
      {initial?.activityId ? (
        <input type="hidden" name="activityId" value={initial.activityId} />
      ) : null}
      <input type="hidden" name="kind" value={kind} />
      <input
        type="hidden"
        name="noDate"
        value={kind === "variable" && noDate ? "true" : "false"}
      />
      {kind === "fija"
        ? weekdays.map((day) => (
            <input
              key={day}
              type="hidden"
              name="weekdays"
              value={String(day)}
            />
          ))
        : null}
      {assigneeIds.map((profileId) => (
        <input
          key={profileId}
          type="hidden"
          name="assigneeIds"
          value={profileId}
        />
      ))}

      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{state.message}</p>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <label htmlFor="schedule-title" className={scheduleLabelClassName}>
          Título de la actividad
        </label>
        <input
          id="schedule-title"
          name="title"
          type="text"
          required
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Ej. Sacar reciclaje o Comprar frutas"
          aria-invalid={Boolean(state.fieldErrors.title)}
          disabled={isPending}
          className={scheduleInputClassName}
        />
        {state.fieldErrors.title ? (
          <p className={scheduleFieldErrorClassName}>
            {state.fieldErrors.title}
          </p>
        ) : null}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={`${scheduleLabelClassName} mb-1`}>
          Tipo de actividad
        </legend>
        <div
          role="radiogroup"
          aria-label="Tipo de actividad"
          className="grid grid-cols-2 gap-1 rounded-full bg-surface-variant p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={kind === "fija"}
            disabled={isPending || (!context.canChangeKind && kind !== "fija")}
            onClick={() => setKind("fija")}
            className={`inline-flex min-h-11 items-center justify-center rounded-full px-3 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 ${
              kind === "fija"
                ? "bg-primary text-on-primary"
                : "bg-transparent text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className="text-label">Fija (recurrente)</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={kind === "variable"}
            disabled={
              isPending || (!context.canChangeKind && kind !== "variable")
            }
            onClick={() => setKind("variable")}
            className={`inline-flex min-h-11 items-center justify-center rounded-full px-3 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 ${
              kind === "variable"
                ? "bg-primary text-on-primary"
                : "bg-transparent text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className="text-label">Variable (puntual)</span>
          </button>
        </div>
        {!context.canChangeKind ? (
          <p className="text-label text-pretty text-on-surface-variant">
            No se puede cambiar el tipo porque la actividad ya tiene historial.
            Si necesitas otro tipo, crea una actividad nueva.
          </p>
        ) : null}
        {state.fieldErrors.kind ? (
          <p className={scheduleFieldErrorClassName}>{state.fieldErrors.kind}</p>
        ) : null}
      </fieldset>

      {kind === "fija" ? (
        <section
          aria-label="Días de la semana"
          className="flex flex-col gap-3 rounded-xl bg-surface-variant p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className={scheduleLabelClassName}>Días de la semana</span>
            <span className="text-label text-on-surface-variant">
              {selectedWeekdaysSummary}
            </span>
          </div>
          <div
            role="group"
            aria-label="Seleccionar días programados"
            className="grid grid-cols-7 gap-1.5"
          >
            {SCHEDULE_WEEKDAYS.map((day) => {
              const pressed = weekdays.includes(day.value);
              return (
                <button
                  key={day.value}
                  type="button"
                  aria-pressed={pressed}
                  aria-label={day.label}
                  disabled={isPending}
                  onClick={() => toggleWeekday(day.value)}
                  className={`inline-flex min-h-11 items-center justify-center rounded-full border text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
                    pressed
                      ? "border-primary bg-primary text-on-primary"
                      : "border-outline bg-surface text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <span className="text-label">{day.short}</span>
                </button>
              );
            })}
          </div>
          {state.fieldErrors.weekdays ? (
            <p className={scheduleFieldErrorClassName}>
              {state.fieldErrors.weekdays}
            </p>
          ) : null}
          <p className="text-label text-pretty text-on-surface-variant">
            {forwardEditHint}
          </p>
        </section>
      ) : (
        <section
          aria-label="Fecha de la actividad variable"
          className="flex flex-col gap-3 rounded-xl bg-surface-variant p-4"
        >
          <div className="flex flex-col gap-2">
            <label
              htmlFor="schedule-date"
              className={scheduleLabelClassName}
            >
              Fecha (opcional)
            </label>
            <input
              id="schedule-date"
              name="scheduledDate"
              type="date"
              value={noDate ? "" : scheduledDate}
              onChange={(event) => {
                setScheduledDate(event.target.value);
                if (event.target.value) {
                  setNoDate(false);
                }
              }}
              disabled={isPending || noDate}
              aria-invalid={Boolean(state.fieldErrors.scheduledDate)}
              className={`${scheduleInputClassName} tabular-nums`}
            />
          </div>

          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={noDate}
              disabled={isPending}
              onChange={(event) => {
                const checked = event.target.checked;
                setNoDate(checked);
                if (checked) {
                  setScheduledDate("");
                }
              }}
              className="size-5 rounded-sm border-outline accent-primary"
            />
            <span className="text-label text-on-surface">
              Dejar sin fecha (enviar a Pendientes)
            </span>
          </label>

          {state.fieldErrors.scheduledDate ? (
            <p className={scheduleFieldErrorClassName}>
              {state.fieldErrors.scheduledDate}
            </p>
          ) : null}
        </section>
      )}

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <label htmlFor="schedule-time" className={scheduleLabelClassName}>
              Hora de inicio (opcional)
            </label>
            <input
              id="schedule-time"
              name="time"
              type="time"
              value={time}
              onChange={(event) => {
                const nextTime = event.target.value;
                setTime(nextTime);
                if (!nextTime) {
                  setEndTime("");
                }
              }}
              disabled={isPending}
              aria-invalid={Boolean(state.fieldErrors.time)}
              aria-describedby={
                state.fieldErrors.time ? "schedule-time-error" : undefined
              }
              className={`${scheduleInputClassName} tabular-nums`}
            />
            {state.fieldErrors.time ? (
              <p
                id="schedule-time-error"
                role="alert"
                className={scheduleFieldErrorClassName}
              >
                {state.fieldErrors.time}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <label
              htmlFor="schedule-end-time"
              className={scheduleLabelClassName}
            >
              Hora de fin (opcional)
            </label>
            <input
              id="schedule-end-time"
              name="endTime"
              type="time"
              min={time || undefined}
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
              disabled={isPending || !time}
              aria-invalid={Boolean(
                state.fieldErrors.endTime ?? state.fieldErrors.durationMinutes,
              )}
              aria-describedby={
                state.fieldErrors.endTime || state.fieldErrors.durationMinutes
                  ? "schedule-end-time-error"
                  : undefined
              }
              className={`${scheduleInputClassName} tabular-nums disabled:opacity-60`}
            />
            {state.fieldErrors.endTime || state.fieldErrors.durationMinutes ? (
              <p
                id="schedule-end-time-error"
                role="alert"
                className={scheduleFieldErrorClassName}
              >
                {state.fieldErrors.endTime ?? state.fieldErrors.durationMinutes}
              </p>
            ) : null}
          </div>
        </div>
        {timeRangeClientHint &&
        !state.fieldErrors.endTime &&
        !state.fieldErrors.durationMinutes ? (
          <p
            className={`text-label tabular-nums ${
              computedDurationMinutes === null
                ? "text-destructive"
                : "text-on-surface-variant"
            }`}
          >
            {timeRangeClientHint}
          </p>
        ) : null}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={`${scheduleLabelClassName} mb-1`}>
          Responsables
        </legend>
        <div
          role="group"
          aria-label="Seleccionar responsables"
          className="flex flex-wrap gap-2"
        >
          {context.assignableProfiles.map((profile) => {
            const selected = assigneeIds.includes(profile.id);
            return (
              <button
                key={profile.id}
                type="button"
                aria-pressed={selected}
                disabled={isPending}
                onClick={() => toggleAssignee(profile.id)}
                className={`inline-flex min-h-11 items-center justify-center rounded-full border px-4 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
                  selected
                    ? "border-primary bg-primary text-on-primary"
                    : "border-outline bg-surface-variant text-on-surface hover:bg-surface-fog"
                }`}
              >
                <span className="text-label">{profile.display_name}</span>
              </button>
            );
          })}
          {context.assignableProfiles.length > 1 ? (
            <button
              type="button"
              aria-pressed={allSelected}
              disabled={isPending}
              onClick={toggleAllAssignees}
              className={`inline-flex min-h-11 items-center justify-center rounded-full border px-4 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
                allSelected
                  ? "border-primary bg-primary text-on-primary"
                  : "border-outline bg-surface text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <span className="text-label">Todos</span>
            </button>
          ) : null}
        </div>
        {state.fieldErrors.assigneeIds ? (
          <p className={scheduleFieldErrorClassName}>
            {state.fieldErrors.assigneeIds}
          </p>
        ) : null}
        <p className="text-label text-pretty text-on-surface-variant">
          Quien sea responsable podrá marcarla como hecha aunque tenga nivel
          Lector.
        </p>
      </fieldset>

      <ConflictNotice
        conflicts={draftConflicts}
        title="Cruce de horario en esta semana"
      />

      <div className="flex flex-col gap-2">
        <label htmlFor="schedule-notes" className={scheduleLabelClassName}>
          Notas (opcional)
        </label>
        <textarea
          id="schedule-notes"
          name="notes"
          rows={3}
          maxLength={2000}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Indicaciones breves para la familia…"
          disabled={isPending}
          aria-invalid={Boolean(state.fieldErrors.notes)}
          className={scheduleTextareaClassName}
        />
        {state.fieldErrors.notes ? (
          <p className={scheduleFieldErrorClassName}>
            {state.fieldErrors.notes}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 pt-2">
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-primary bg-primary px-5 text-body-md text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
        >
          {isPending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          <span className="text-body-md">
            {isPending
              ? "Guardando…"
              : mode === "create"
                ? "Guardar actividad"
                : "Guardar cambios"}
          </span>
        </button>

        <Link
          href={cancelHref}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-primary bg-surface px-5 text-body-md text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="text-body-md">Cancelar</span>
        </Link>
      </div>
    </form>
  );
}
