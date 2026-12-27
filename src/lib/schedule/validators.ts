import { z } from "zod";

import {
  SCHEDULE_ACTIVITY_KINDS,
  type ScheduleActivityKind,
} from "./catalog.ts";
import { isValidIsoDate } from "./dates.ts";
import { weekdaysToMask } from "./masks.ts";
import { timeToMinutes } from "./occurrences.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TIME_INPUT_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/** Convierte `HH:MM` (o `HH:MM:SS` válido) en la hora `HH:MM:SS` que espera el RPC. */
export function normalizeTimeForDb(
  value: string | null | undefined,
): string | null {
  if (!value) {
    return null;
  }
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(value.trim());
  return match ? `${match[1]}:${match[2]}:00` : null;
}

const titleSchema = z.preprocess(
  (value) => (value == null ? "" : value),
  z
    .string({ error: "El título es obligatorio." })
    .trim()
    .min(1, { error: "Escribe un título para la actividad." })
    .max(120, {
      error: "El título no puede superar 120 caracteres.",
    }),
);

const kindSchema = z.preprocess(
  (value) => (value == null ? "" : value),
  z.enum(SCHEDULE_ACTIVITY_KINDS, {
    error: "Elige el tipo de actividad (Fija o Variable).",
  }),
);

const weekdaysSchema = z.preprocess(
  (value) => {
    if (value == null || value === "") {
      return [];
    }
    if (Array.isArray(value)) {
      return value.map((item) =>
        typeof item === "string" ? Number(item) : item,
      );
    }
    return [typeof value === "string" ? Number(value) : value];
  },
  z
    .array(
      z
        .number({ error: "Día de la semana inválido." })
        .int({ error: "Día de la semana inválido." })
        .min(1, { error: "Día de la semana inválido." })
        .max(7, { error: "Día de la semana inválido." }),
      { error: "Los días de la semana no son válidos." },
    )
    .refine((days) => new Set(days).size === days.length, {
      error: "No repitas días de la semana.",
    }),
);

const scheduledDateSchema = z.preprocess(
  (value) => {
    if (value == null) {
      return "";
    }
    return typeof value === "string" ? value.trim() : value;
  },
  z
    .string({ error: "La fecha no es válida." })
    .refine((value) => value === "" || isValidIsoDate(value), {
      error: "La fecha no es válida.",
    }),
);

const timeSchema = z.preprocess(
  (value) => {
    if (value == null) {
      return "";
    }
    return typeof value === "string" ? value.trim() : value;
  },
  z
    .string({ error: "La hora no es válida." })
    .refine((value) => value === "" || TIME_INPUT_PATTERN.test(value), {
      error: "La hora debe tener el formato HH:MM.",
    })
    .transform((value) => (value === "" ? null : normalizeTimeForDb(value))),
);

const endTimeSchema = z.preprocess(
  (value) => {
    if (value == null) {
      return "";
    }
    return typeof value === "string" ? value.trim() : value;
  },
  z
    .string({ error: "La hora de fin no es válida." })
    .refine((value) => value === "" || TIME_INPUT_PATTERN.test(value), {
      error: "La hora de fin debe tener el formato HH:MM.",
    })
    .transform((value) => (value === "" ? null : normalizeTimeForDb(value))),
);

const durationSchema = z.preprocess(
  (value) => {
    if (value == null || value === "") {
      return null;
    }
    return typeof value === "string" ? Number(value) : value;
  },
  z.union(
    [
      z
        .number({ error: "La duración no es válida." })
        .int({ error: "La duración debe ser un número entero de minutos." })
        .min(1, {
          error: "La hora de fin debe ser posterior a la hora de inicio.",
        })
        .max(1439, {
          error: "La actividad debe terminar dentro del mismo día.",
        }),
      z.null(),
    ],
    { error: "La duración no es válida." },
  ),
);

const notesSchema = z
  .preprocess(
    (value) => (value == null ? "" : value),
    z
      .string({ error: "Las notas no son válidas." })
      .trim()
      .max(2000, {
        error: "Las notas no pueden superar 2000 caracteres.",
      }),
  )
  .transform((value) => (value.length > 0 ? value : null));

const assigneeIdsSchema = z.preprocess(
  (value) => {
    if (value == null || value === "") {
      return [];
    }
    if (Array.isArray(value)) {
      return value.filter(
        (item) => !(typeof item === "string" && item.trim() === ""),
      );
    }
    return [value];
  },
  z
    .array(
      z
        .string({ error: "Uno de los responsables no es válido." })
        .refine(isValidUuid, {
          error: "Uno de los responsables no es válido.",
        }),
      { error: "Los responsables no son válidos." },
    )
    .min(1, { error: "Elige al menos un responsable." })
    .refine((ids) => new Set(ids).size === ids.length, {
      error: "Un responsable no puede repetirse.",
    }),
);

export const scheduleActivityIdSchema = z.uuid({
  error: "La actividad no es válida.",
});

export const occurrenceIdSchema = z.uuid({
  error: "La ocurrencia no es válida.",
});

export type ScheduleActivityPayload = {
  kind: ScheduleActivityKind;
  title: string;
  weekdayMask: number | null;
  scheduledDate: string | null;
  time: string | null;
  durationMinutes: number | null;
  notes: string | null;
  assigneeIds: string[];
};

/**
 * Formulario de crear/editar actividad (RF-32 y RF-33).
 * Normaliza los campos de formulario al payload que consumen las RPCs.
 */
export const scheduleActivityFormSchema = z
  .object(
    {
      title: titleSchema,
      kind: kindSchema,
      weekdays: weekdaysSchema,
      scheduledDate: scheduledDateSchema,
      time: timeSchema,
      endTime: endTimeSchema.optional().default(null),
      durationMinutes: durationSchema.optional().default(null),
      notes: notesSchema,
      assigneeIds: assigneeIdsSchema,
    },
    { error: "Revisa los datos de la actividad." },
  )
  .superRefine((data, context) => {
    if (data.kind === "fija") {
      if (data.weekdays.length === 0) {
        context.addIssue({
          code: "custom",
          path: ["weekdays"],
          message: "Elige al menos un día de la semana.",
        });
      }
      if (data.scheduledDate !== "") {
        context.addIssue({
          code: "custom",
          path: ["scheduledDate"],
          message: "Una actividad fija no lleva una fecha única.",
        });
      }
    } else if (data.weekdays.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["weekdays"],
        message: "Una actividad variable no repite días de la semana.",
      });
    }

    const startMinutes = timeToMinutes(data.time);
    const endMinutes = timeToMinutes(data.endTime);

    if (data.endTime !== null) {
      if (startMinutes === null) {
        context.addIssue({
          code: "custom",
          path: ["endTime"],
          message: "Indica primero la hora de inicio.",
        });
      } else if (endMinutes === null || endMinutes <= startMinutes) {
        context.addIssue({
          code: "custom",
          path: ["endTime"],
          message: "La hora de fin debe ser posterior a la hora de inicio.",
        });
      }
    } else if (data.durationMinutes !== null) {
      if (startMinutes === null) {
        context.addIssue({
          code: "custom",
          path: ["endTime"],
          message: "Indica primero la hora de inicio.",
        });
      } else if (startMinutes + data.durationMinutes > 1439) {
        context.addIssue({
          code: "custom",
          path: ["endTime"],
          message: "La actividad debe terminar dentro del mismo día.",
        });
      }
    }
  })
  .transform((data): ScheduleActivityPayload => {
    const kind = data.kind as ScheduleActivityKind;
    const startMinutes = timeToMinutes(data.time);
    const endMinutes = timeToMinutes(data.endTime);
    const computedDuration =
      data.endTime !== null && startMinutes !== null && endMinutes !== null
        ? endMinutes - startMinutes
        : data.durationMinutes;

    return {
      kind,
      title: data.title,
      weekdayMask: kind === "fija" ? weekdaysToMask(data.weekdays) : null,
      scheduledDate:
        kind === "variable" && data.scheduledDate !== ""
          ? data.scheduledDate
          : null,
      time: data.time,
      durationMinutes: computedDuration,
      notes: data.notes,
      assigneeIds: data.assigneeIds,
    };
  });

const flagSchema = z.preprocess(
  (value) => {
    if (typeof value === "boolean") {
      return value;
    }
    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (normalized === "true" || normalized === "1" || normalized === "on") {
        return true;
      }
      if (
        normalized === "false" ||
        normalized === "0" ||
        normalized === "off" ||
        normalized === ""
      ) {
        return false;
      }
    }
    return value;
  },
  z.boolean({ error: "La acción no es válida." }),
);

const isoDateRequiredSchema = z.preprocess(
  (value) => {
    if (value == null) {
      return "";
    }
    return typeof value === "string" ? value.trim() : value;
  },
  z
    .string({ error: "Elige una fecha válida." })
    .refine(isValidIsoDate, { error: "Elige una fecha válida." }),
);

export const setOccurrenceCompletedSchema = z.object({
  occurrenceId: occurrenceIdSchema,
  completed: flagSchema,
});

export const setOccurrenceSkippedSchema = z.object({
  occurrenceId: occurrenceIdSchema,
  skipped: flagSchema,
});

export const moveOccurrenceSchema = z.object({
  occurrenceId: occurrenceIdSchema,
  newDate: isoDateRequiredSchema,
});

export const assignVariableSchema = z.object({
  activityId: scheduleActivityIdSchema,
  date: isoDateRequiredSchema,
});

export const archiveActivitySchema = z.object({
  activityId: scheduleActivityIdSchema,
});

export type SetOccurrenceCompletedInput = z.infer<
  typeof setOccurrenceCompletedSchema
>;
export type SetOccurrenceSkippedInput = z.infer<
  typeof setOccurrenceSkippedSchema
>;
export type MoveOccurrenceInput = z.infer<typeof moveOccurrenceSchema>;
export type AssignVariableInput = z.infer<typeof assignVariableSchema>;
export type ArchiveActivityInput = z.infer<typeof archiveActivitySchema>;

/** Primer mensaje de error por campo, listo para el formulario. */
export function getScheduleFieldErrors(
  error: z.ZodError,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key =
      issue.path.length > 0 ? String(issue.path[0]) : "form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}
