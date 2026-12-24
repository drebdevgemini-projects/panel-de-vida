/**
 * Catálogo fijo del módulo Estudio bíblico (RF-19).
 * Las claves se guardan en Postgres; las etiquetas visibles están en español.
 */

export const STUDY_CATEGORIES = [
  "jw_broadcasting",
  "jehova",
  "jesus",
  "organizacion",
  "historia_ciencia",
  "cualidades",
  "servicio",
  "familia",
] as const;

export type StudyCategory = (typeof STUDY_CATEGORIES)[number];

export const JW_CATEGORY: StudyCategory = "jw_broadcasting";

export const NON_JW_CATEGORIES = [
  "jehova",
  "jesus",
  "organizacion",
  "historia_ciencia",
  "cualidades",
  "servicio",
  "familia",
] as const satisfies readonly StudyCategory[];

export const STUDY_CATEGORY_LABELS: Record<StudyCategory, string> = {
  jw_broadcasting: "JW Broadcasting",
  jehova: "Jehová",
  jesus: "Jesús",
  organizacion: "Organización",
  historia_ciencia: "Historia y ciencia",
  cualidades: "Cualidades",
  servicio: "Servicio",
  familia: "Familia",
};

export function isStudyCategory(value: string): value is StudyCategory {
  return (STUDY_CATEGORIES as readonly string[]).includes(value);
}

export function getStudyCategoryLabel(category: StudyCategory): string {
  return STUDY_CATEGORY_LABELS[category];
}

export const STUDY_SECTIONS = [
  {
    type: "discurso_video",
    position: 1,
    label: "Discurso o video",
  },
  {
    type: "preguntas",
    position: 2,
    label: "Preguntas",
  },
  {
    type: "interactivo",
    position: 3,
    label: "Interactivo",
  },
] as const;

export type StudySectionType = (typeof STUDY_SECTIONS)[number]["type"];

export const STUDY_SECTION_TYPES = [
  "discurso_video",
  "preguntas",
  "interactivo",
] as const satisfies readonly StudySectionType[];

const SECTION_BY_TYPE = new Map(
  STUDY_SECTIONS.map((section) => [section.type, section]),
);

export function getStudySection(type: StudySectionType) {
  return SECTION_BY_TYPE.get(type)!;
}

export const STUDY_TOPIC_STATUSES = [
  "guardado",
  "programado",
  "abordado",
] as const;

export type StudyTopicStatus = (typeof STUDY_TOPIC_STATUSES)[number];

export const STUDY_STATUS_LABELS: Record<StudyTopicStatus, string> = {
  guardado: "Guardado",
  programado: "Programado",
  abordado: "Abordado",
};
