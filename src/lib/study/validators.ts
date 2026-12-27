import { z } from "zod";

import { STUDY_CATEGORIES, STUDY_SECTION_TYPES } from "./catalog.ts";
import { isValidIsoDate, isValidMonthStart } from "./dates.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function decodeLinksField(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  if (!value.trim()) {
    return [];
  }
  try {
    return JSON.parse(value);
  } catch {
    return "invalid-json";
  }
}

const officialStudyUrlSchema = z
  .string({ error: "Escribe un enlace oficial de jw.org." })
  .trim()
  .min(1, { error: "Escribe un enlace oficial de jw.org." })
  .max(2048, { error: "El enlace es demasiado largo." })
  .superRefine((value, context) => {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      context.addIssue({
        code: "custom",
        message: "Escribe un enlace válido de jw.org (http o https).",
      });
      return;
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      context.addIssue({
        code: "custom",
        message: "El enlace debe empezar por http:// o https://.",
      });
      return;
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== "jw.org" && !host.endsWith(".jw.org")) {
      context.addIssue({
        code: "custom",
        message: "Usa un enlace oficial del dominio jw.org.",
      });
    }
  });

const studyLinkSchema = z.object({
  label: z
    .string({ error: "La etiqueta del enlace no es válida." })
    .trim()
    .max(80, { error: "La etiqueta del enlace no puede superar 80 caracteres." })
    .optional()
    .default(""),
  url: officialStudyUrlSchema,
});

function prepareLinks(value: unknown): unknown {
  const decoded = decodeLinksField(value);
  if (!Array.isArray(decoded)) {
    return decoded;
  }
  return decoded.filter((row) => {
    if (!row || typeof row !== "object") {
      return true;
    }
    const record = row as Record<string, unknown>;
    const label =
      typeof record.label === "string" ? record.label.trim() : record.label;
    const url =
      typeof record.url === "string" ? record.url.trim() : record.url;
    return !(label === "" && url === "");
  });
}

export function createStudyLinksSchema({
  min,
  requiredMessage,
}: {
  min: 0 | 1;
  requiredMessage?: string;
}) {
  const arraySchema = z
    .array(studyLinkSchema, {
      error: "Los enlaces no tienen un formato válido.",
    })
    .max(8, { error: "Puedes agregar como máximo 8 enlaces." });

  const withMin =
    min === 1
      ? arraySchema.min(
          1,
          requiredMessage ?? "Agrega al menos un enlace oficial de jw.org.",
        )
      : arraySchema;

  return z.preprocess(prepareLinks, withMin);
}

const titleSchema = z
  .string({ error: "El título es obligatorio." })
  .trim()
  .min(1, { error: "El título es obligatorio." })
  .max(120, { error: "El título no puede superar 120 caracteres." });

const categorySchema = z.enum(STUDY_CATEGORIES, {
  error: "La categoría no es válida.",
});

function optionalText(max: number, message: string) {
  return z
    .preprocess(
      (value) => (value == null ? "" : value),
      z
        .string({ error: message })
        .trim()
        .max(max, { error: message }),
    )
    .transform((value) => (value.length > 0 ? value : null));
}

const referenceSchema = optionalText(
  120,
  "La lectura o cita no puede superar 120 caracteres.",
);
const notesSchema = optionalText(
  4000,
  "Las notas no pueden superar 4000 caracteres.",
);

export const createStudyTopicSchema = z.object({
  title: titleSchema,
  category: categorySchema,
  reference: referenceSchema,
  notes: notesSchema,
  links: createStudyLinksSchema({ min: 1 }),
});

export const updateStudyTopicSchema = createStudyTopicSchema.extend({
  topicId: z.uuid({ error: "El tema no es válido." }),
});

export const generateStudyPlanSchema = z.object({
  monthStart: z
    .string({ error: "El mes no es válido." })
    .refine(isValidMonthStart, { error: "El mes no es válido." }),
});

export const updatePlanWeekSchema = z.object({
  planWeekId: z.uuid({ error: "La semana no es válida." }),
  category: categorySchema,
});

const sectionBodySchema = z
  .preprocess(
    (value) => (value == null ? "" : value),
    z
      .string({ error: "El texto de la sección no es válido." })
      .trim()
      .max(6000, {
        error: "El texto de una sección no puede superar 6000 caracteres.",
      }),
  )
  .transform((value) => value);

const responsibleIdSchema = z
  .preprocess(
    (value) => (value == null ? "" : value),
    z.string({ error: "El responsable no es válido." }),
  )
  .refine((value) => value === "" || isValidUuid(value), {
    error: "El responsable no es válido.",
  })
  .transform((value) => (value === "" ? null : value));

export const studySectionInputSchema = z.object({
  body: sectionBodySchema,
  responsibleId: responsibleIdSchema,
  links: createStudyLinksSchema({ min: 0 }),
});

const sectionsInputSchema = z
  .object(
    {
      discurso_video: studySectionInputSchema,
      preguntas: studySectionInputSchema,
      interactivo: studySectionInputSchema,
    },
    { error: "Revisa las secciones del programa." },
  )
  .superRefine((sections, context) => {
    const hasContent = STUDY_SECTION_TYPES.some((type) => {
      const section = sections[type];
      return section.body.length > 0 || section.links.length > 0;
    });
    if (!hasContent) {
      context.addIssue({
        code: "custom",
        path: [],
        message: "Agrega al menos una sección con texto o enlace.",
      });
    }
  });

const sessionIdSchema = z
  .preprocess(
    (value) => (value == null || value === "" ? null : value),
    z.union([z.uuid({ error: "La sesión no es válida." }), z.null()]),
  )
  .transform((value) => value);

const scheduledTimeSchema = z
  .preprocess(
    (value) => (value == null ? "" : value),
    z.string({ error: "La hora no es válida." }),
  )
  .refine((value) => value === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(value), {
    error: "La hora no es válida.",
  })
  .transform((value) => (value === "" ? null : value));

const scheduledEndTimeSchema = z
  .preprocess(
    (value) => (value == null ? "" : value),
    z.string({ error: "La hora de fin no es válida." }),
  )
  .refine((value) => value === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(value), {
    error: "La hora de fin no es válida.",
  })
  .transform((value) => (value === "" ? null : value));

export const studySessionInputSchema = z
  .object({
    sessionId: sessionIdSchema,
    planWeekId: z.uuid({ error: "La semana no es válida." }),
    topicId: z.uuid({ error: "Elige un tema de la categoría." }),
    scheduledDate: z
      .string({ error: "La fecha no es válida." })
      .refine(isValidIsoDate, { error: "La fecha no es válida." }),
    scheduledTime: scheduledTimeSchema,
    scheduledEndTime: scheduledEndTimeSchema.optional().default(null),
    sections: sectionsInputSchema,
  })
  .superRefine((data, context) => {
    if (data.scheduledEndTime !== null) {
      if (data.scheduledTime === null) {
        context.addIssue({
          code: "custom",
          path: ["scheduledEndTime"],
          message: "Indica primero la hora de inicio.",
        });
      } else if (data.scheduledEndTime <= data.scheduledTime) {
        context.addIssue({
          code: "custom",
          path: ["scheduledEndTime"],
          message: "La hora de fin debe ser posterior a la hora de inicio.",
        });
      }
    }
  });

export const completeStudySessionSchema = z.object({
  sessionId: z.uuid({ error: "La sesión no es válida." }),
});

export type StudyLinkInput = z.infer<typeof studyLinkSchema>;
export type CreateStudyTopicInput = z.infer<typeof createStudyTopicSchema>;
export type UpdateStudyTopicInput = z.infer<typeof updateStudyTopicSchema>;
export type GenerateStudyPlanInput = z.infer<typeof generateStudyPlanSchema>;
export type UpdatePlanWeekInput = z.infer<typeof updatePlanWeekSchema>;
export type StudySectionInput = z.infer<typeof studySectionInputSchema>;
export type StudySessionInput = z.infer<typeof studySessionInputSchema>;
