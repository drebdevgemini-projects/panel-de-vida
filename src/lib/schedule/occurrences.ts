import {
  COMPLIANCE_WINDOW_DAYS,
  type OccurrenceStatus,
} from "./catalog.ts";
import {
  addDaysIso,
  getIsoWeekday,
  getWeekDays,
  isValidIsoDate,
} from "./dates.ts";
import type {
  DayGroup,
  OccurrenceKindGuardFields,
  OccurrenceStateFields,
} from "./types.ts";

/**
 * Reglas de estado, ventana de 7 días y permisos por ocurrencia.
 * Todo se deriva con la fecha local de Bogotá (`todayIso`), sin cron.
 */

export function getGraceEndIso(scheduledDate: string): string {
  return addDaysIso(scheduledDate, COMPLIANCE_WINDOW_DAYS);
}

export function isOccurrenceFuture(
  scheduledDate: string,
  todayIso: string,
): boolean {
  return scheduledDate > todayIso;
}

/** `scheduled <= hoy <= scheduled + 7` (incluye el último día completo). */
export function isOccurrenceWithinWindow(
  scheduledDate: string,
  todayIso: string,
): boolean {
  return (
    scheduledDate <= todayIso && todayIso <= getGraceEndIso(scheduledDate)
  );
}

/** `hoy > scheduled + 7`: cerrada e inmutable. */
export function isOccurrenceClosed(
  scheduledDate: string,
  todayIso: string,
): boolean {
  return todayIso > getGraceEndIso(scheduledDate);
}

export function isOccurrenceMarked(
  occurrence: Pick<OccurrenceStateFields, "completed_at" | "skipped_at">,
): boolean {
  return occurrence.completed_at !== null || occurrence.skipped_at !== null;
}

export function getOccurrenceStatus(
  occurrence: OccurrenceStateFields,
  todayIso: string,
): OccurrenceStatus {
  if (
    !isValidIsoDate(occurrence.scheduled_date) ||
    !isValidIsoDate(todayIso)
  ) {
    throw new Error("Fecha inválida.");
  }
  // Las marcas explícitas (cumplida/saltada) prevalecen sobre "futura":
  // una ocurrencia futura saltada debe mostrarse como saltada.
  if (occurrence.completed_at !== null) {
    return "cumplida";
  }
  if (occurrence.skipped_at !== null) {
    return "saltada";
  }
  if (occurrence.scheduled_date > todayIso) {
    return "futura";
  }
  if (todayIso <= getGraceEndIso(occurrence.scheduled_date)) {
    return "pendiente";
  }
  return "no_cumplida";
}

export type OccurrenceActionContext = {
  occurrence: OccurrenceStateFields;
  todayIso: string;
  isEditor: boolean;
  isResponsible?: boolean;
  activityArchived?: boolean;
};

/**
 * Marcar como hecha: Editor/Admin o Lector responsable, ocurrencia no marcada,
 * no futura y dentro de la ventana de 7 días (RF-36).
 */
export function canMarkDone(context: OccurrenceActionContext): boolean {
  const { occurrence, todayIso, isEditor } = context;
  if (context.activityArchived) {
    return false;
  }
  if (
    occurrence.completed_at !== null ||
    occurrence.skipped_at !== null
  ) {
    return false;
  }
  if (!isOccurrenceWithinWindow(occurrence.scheduled_date, todayIso)) {
    return false;
  }
  return isEditor || context.isResponsible === true;
}

/** Desmarcar: solo Editor/Admin, cumplida y dentro de la ventana. */
export function canUnmarkDone(context: OccurrenceActionContext): boolean {
  const { occurrence, todayIso, isEditor } = context;
  if (context.activityArchived || !isEditor) {
    return false;
  }
  if (occurrence.completed_at === null) {
    return false;
  }
  return isOccurrenceWithinWindow(occurrence.scheduled_date, todayIso);
}

/** Saltar: solo Editor/Admin, no cumplida, no saltada y no cerrada. */
export function canSkipOccurrence(context: OccurrenceActionContext): boolean {
  const { occurrence, todayIso, isEditor } = context;
  if (context.activityArchived || !isEditor) {
    return false;
  }
  if (
    occurrence.completed_at !== null ||
    occurrence.skipped_at !== null
  ) {
    return false;
  }
  return !isOccurrenceClosed(occurrence.scheduled_date, todayIso);
}

/** Deshacer salto: solo Editor/Admin, saltada, no cumplida y no cerrada. */
export function canUnskipOccurrence(context: OccurrenceActionContext): boolean {
  const { occurrence, todayIso, isEditor } = context;
  if (context.activityArchived || !isEditor) {
    return false;
  }
  if (
    occurrence.skipped_at === null ||
    occurrence.completed_at !== null
  ) {
    return false;
  }
  return !isOccurrenceClosed(occurrence.scheduled_date, todayIso);
}

/** Reprogramar: solo Editor/Admin, no marcada y no cerrada (RF-38). */
export function canMoveOccurrence(context: OccurrenceActionContext): boolean {
  const { occurrence, todayIso, isEditor } = context;
  if (context.activityArchived || !isEditor) {
    return false;
  }
  if (isOccurrenceMarked(occurrence)) {
    return false;
  }
  return !isOccurrenceClosed(occurrence.scheduled_date, todayIso);
}

/**
 * Actividad variable en solo lectura cuando su ocurrencia está marcada o
 * cerrada por la regla de 7 días (RF-33). Sin ocurrencia es editable.
 */
export function isVariableActivityLocked(
  occurrence: OccurrenceStateFields | null,
  todayIso: string,
): boolean {
  if (!occurrence) {
    return false;
  }
  if (isOccurrenceMarked(occurrence)) {
    return true;
  }
  return isOccurrenceClosed(occurrence.scheduled_date, todayIso);
}

/**
 * Cambio de tipo Fija ↔ Variable: solo sin ocurrencias marcadas ni
 * ocurrencias con fecha original anterior a hoy (RF-33).
 */
export function canChangeActivityKind(
  occurrences: readonly OccurrenceKindGuardFields[],
  todayIso: string,
): boolean {
  return occurrences.every(
    (occurrence) =>
      !isOccurrenceMarked(occurrence) &&
      occurrence.original_date >= todayIso,
  );
}

/**
 * Edición de fija: si la ocurrencia de hoy está marcada, el nuevo patrón
 * empieza mañana para conservarla; en otro caso empieza hoy.
 */
export function getEffectiveFixedEditDate({
  occurrences,
  todayIso,
}: {
  occurrences: readonly OccurrenceKindGuardFields[];
  todayIso: string;
}): string {
  const todayMarked = occurrences.some(
    (occurrence) =>
      occurrence.original_date === todayIso && isOccurrenceMarked(occurrence),
  );
  return todayMarked ? addDaysIso(todayIso, 1) : todayIso;
}

export function timeToMinutes(time: string | null | undefined): number | null {
  if (!time) {
    return null;
  }
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(time);
  if (!match) {
    return null;
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export type SortableOccurrence = {
  time: string | null;
  title?: string;
};

/** Orden del día: por hora ascendente, sin hora al final; empate por título. */
export function sortOccurrencesForDay<T extends SortableOccurrence>(
  occurrences: readonly T[],
): T[] {
  return [...occurrences].sort((a, b) => {
    const timeA = timeToMinutes(a.time);
    const timeB = timeToMinutes(b.time);
    if (timeA === null && timeB !== null) {
      return 1;
    }
    if (timeA !== null && timeB === null) {
      return -1;
    }
    if (timeA !== null && timeB !== null && timeA !== timeB) {
      return timeA - timeB;
    }
    return (a.title ?? "").localeCompare(b.title ?? "", "es");
  });
}

/** Agrupa las ocurrencias en los 7 días (lunes–domingo) de la semana. */
export function groupOccurrencesByDay<
  T extends SortableOccurrence & { scheduled_date: string },
>(
  occurrences: readonly T[],
  mondayIso: string,
): DayGroup<T>[] {
  const days = getWeekDays(mondayIso);
  const byDate = new Map<string, T[]>();
  for (const occurrence of occurrences) {
    const list = byDate.get(occurrence.scheduled_date) ?? [];
    list.push(occurrence);
    byDate.set(occurrence.scheduled_date, list);
  }
  return days.map((dateIso) => ({
    dateIso,
    weekday: getIsoWeekday(dateIso),
    occurrences: sortOccurrencesForDay(byDate.get(dateIso) ?? []),
  }));
}
