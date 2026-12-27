/**
 * Códigos estables de error lanzados por las RPCs de Horario (`P0001`) y su
 * traducción a mensajes claros en español. Nunca se muestran errores crudos.
 */

export const SCHEDULE_ERROR_MESSAGES = {
  schedule_forbidden: "No tienes permiso para realizar esta acción.",
  schedule_no_assignees: "Elige al menos un responsable.",
  schedule_assignee_invalid:
    "Uno de los responsables no existe, está inactivo o no tiene acceso al horario.",
  schedule_title_invalid:
    "El título es obligatorio y no puede superar 120 caracteres.",
  schedule_time_invalid: "La hora debe tener el formato HH:MM.",
  schedule_end_time_without_start: "Indica primero la hora de inicio.",
  schedule_end_time_range:
    "La hora de fin debe ser posterior a la hora de inicio.",
  schedule_duration_invalid:
    "La hora de fin debe ser posterior a la hora de inicio.",
  schedule_study_managed:
    "Esta actividad proviene del Estudio bíblico; gestiónala desde su programa de estudio.",
  schedule_notes_invalid: "Las notas no pueden superar 2000 caracteres.",
  schedule_kind_invalid: "El tipo de actividad no es válido.",
  schedule_weekday_invalid: "Elige al menos un día de la semana válido.",
  schedule_date_invalid: "La fecha no es válida.",
  schedule_date_past: "Elige una fecha de hoy en adelante.",
  schedule_duplicate_date: "Esa actividad ya tiene una ocurrencia en ese día.",
  schedule_activity_not_found: "La actividad ya no existe.",
  schedule_activity_archived:
    "La actividad está archivada y no se puede modificar.",
  schedule_activity_locked: "La actividad está en solo lectura.",
  schedule_type_locked:
    "No se puede cambiar el tipo porque la actividad ya tiene historial. Crea una actividad nueva.",
  schedule_occurrence_not_found: "La ocurrencia ya no existe.",
  schedule_occurrence_skipped:
    "Esta ocurrencia está saltada; deshaz el salto primero.",
  schedule_occurrence_completed:
    "Esta ocurrencia ya está cumplida; desmárcala primero.",
  schedule_occurrence_future: "Aún no puedes marcar una ocurrencia futura.",
  schedule_occurrence_closed:
    "El plazo de 7 días ya venció; la ocurrencia está cerrada.",
  schedule_occurrence_exists: "La actividad variable ya tiene una fecha.",
  schedule_invalid_input: "Los datos enviados no son válidos.",
  schedule_range_invalid: "El rango de fechas no es válido.",
} as const;

export type ScheduleErrorCode = keyof typeof SCHEDULE_ERROR_MESSAGES;

export const SCHEDULE_FALLBACK_ERROR =
  "No se pudo completar la acción. Inténtalo de nuevo.";

export function getScheduleErrorCode(error: unknown): ScheduleErrorCode | null {
  if (!error) {
    return null;
  }
  const candidates: string[] = [];
  if (typeof error === "string") {
    candidates.push(error);
  } else if (typeof error === "object") {
    const record = error as Record<string, unknown>;
    for (const key of ["message", "details", "hint", "code"]) {
      if (typeof record[key] === "string") {
        candidates.push(record[key] as string);
      }
    }
  }
  for (const text of candidates) {
    for (const code of Object.keys(SCHEDULE_ERROR_MESSAGES)) {
      if (text.includes(code)) {
        return code as ScheduleErrorCode;
      }
    }
  }
  return null;
}

export function translateScheduleError(error: unknown): string {
  const code = getScheduleErrorCode(error);
  return code ? SCHEDULE_ERROR_MESSAGES[code] : SCHEDULE_FALLBACK_ERROR;
}

export function isScheduleErrorCode(
  error: unknown,
  code: ScheduleErrorCode,
): boolean {
  return getScheduleErrorCode(error) === code;
}
