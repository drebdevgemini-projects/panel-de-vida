/**
 * Catálogo fijo del módulo Horario semanal.
 * Las claves se guardan en Postgres; las etiquetas visibles están en español.
 */

export const SCHEDULE_ACTIVITY_KINDS = ["fija", "variable"] as const;

export type ScheduleActivityKind = (typeof SCHEDULE_ACTIVITY_KINDS)[number];

export const ACTIVITY_KIND_LABELS: Record<ScheduleActivityKind, string> = {
  fija: "Fija",
  variable: "Variable",
};

export function isScheduleActivityKind(
  value: string,
): value is ScheduleActivityKind {
  return (SCHEDULE_ACTIVITY_KINDS as readonly string[]).includes(value);
}

export function getActivityKindLabel(kind: ScheduleActivityKind): string {
  return ACTIVITY_KIND_LABELS[kind];
}

/** Días ISO 1–7 (lunes–domingo), en el orden en que se muestran. */
export const SCHEDULE_WEEKDAYS = [
  { value: 1, short: "L", label: "Lunes", shortLabel: "Lun" },
  { value: 2, short: "M", label: "Martes", shortLabel: "Mar" },
  { value: 3, short: "X", label: "Miércoles", shortLabel: "Mié" },
  { value: 4, short: "J", label: "Jueves", shortLabel: "Jue" },
  { value: 5, short: "V", label: "Viernes", shortLabel: "Vie" },
  { value: 6, short: "S", label: "Sábado", shortLabel: "Sáb" },
  { value: 7, short: "D", label: "Domingo", shortLabel: "Dom" },
] as const;

export type ScheduleWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const SCHEDULE_WEEKDAY_VALUES = [1, 2, 3, 4, 5, 6, 7] as const;

export function getWeekdayLabel(weekday: number): string {
  return SCHEDULE_WEEKDAYS.find((day) => day.value === weekday)?.label ?? "";
}

export function getWeekdayShortLabel(weekday: number): string {
  return (
    SCHEDULE_WEEKDAYS.find((day) => day.value === weekday)?.shortLabel ?? ""
  );
}

export const SCHEDULE_DURATION_VALUES = [15, 20, 30, 60] as const;

export type ScheduleDurationMinutes =
  (typeof SCHEDULE_DURATION_VALUES)[number];

export const DURATION_OPTIONS: ReadonlyArray<{
  value: ScheduleDurationMinutes | null;
  label: string;
}> = [
  { value: null, label: "Sin duración" },
  { value: 15, label: "15 min" },
  { value: 20, label: "20 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "60 min" },
];

export function getDurationLabel(minutes: number | null): string {
  if (minutes === null || minutes <= 0) {
    return "Sin hora de fin";
  }
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours === 0) {
    return `${remaining} min`;
  }
  if (remaining === 0) {
    return `${hours} h`;
  }
  return `${hours} h ${remaining} min`;
}

export const OCCURRENCE_STATUSES = [
  "cumplida",
  "no_cumplida",
  "saltada",
  "pendiente",
  "futura",
] as const;

export type OccurrenceStatus = (typeof OCCURRENCE_STATUSES)[number];

export const OCCURRENCE_STATUS_LABELS: Record<OccurrenceStatus, string> = {
  cumplida: "Cumplida",
  no_cumplida: "No cumplida",
  saltada: "Saltada",
  pendiente: "Pendiente",
  futura: "Futura",
};

export const NO_DATE_LABEL = "Sin fecha";

export const COMPLIANCE_WINDOW_DAYS = 7;

/** Estados posibles de una casilla del mapa por actividad. */
export const HEATMAP_CELL_STATES = [
  ...OCCURRENCE_STATUSES,
  "sin_datos",
] as const;

export type HeatmapCellState = (typeof HEATMAP_CELL_STATES)[number];

export const HEATMAP_CELL_STATE_LABELS: Record<HeatmapCellState, string> = {
  ...OCCURRENCE_STATUS_LABELS,
  sin_datos: "Sin programar",
};

export const HEATMAP_BANDS = [
  "sin_datos",
  "cero",
  "bajo",
  "medio",
  "alto",
] as const;

export type HeatmapBand = (typeof HEATMAP_BANDS)[number];

export const HEATMAP_BAND_LABELS: Record<HeatmapBand, string> = {
  sin_datos: "Sin datos",
  cero: "0 %",
  bajo: "1–66 %",
  medio: "67–99 %",
  alto: "100 %",
};

export const HEATMAP_BAND_DESCRIPTIONS: Record<HeatmapBand, string> = {
  sin_datos: "Sin ocurrencias programadas o denominador cero",
  cero: "Ninguna cumplida",
  bajo: "Cumplimiento bajo",
  medio: "Cumplimiento medio",
  alto: "Cumplimiento total",
};

export const SCHEDULE_MODULE_TABS = [
  { key: "semana", label: "Semana", href: "/horario" },
  { key: "pendientes", label: "Pendientes", href: "/horario/pendientes" },
  { key: "mapa", label: "Mapa", href: "/horario/mapa" },
] as const;

export type ScheduleModuleTab = (typeof SCHEDULE_MODULE_TABS)[number]["key"];

export const SEMESTER_OPTIONS = [
  { half: 1, label: "Enero–Junio" },
  { half: 2, label: "Julio–Diciembre" },
] as const;
