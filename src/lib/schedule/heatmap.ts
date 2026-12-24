import {
  HEATMAP_BAND_DESCRIPTIONS,
  HEATMAP_BAND_LABELS,
  HEATMAP_CELL_STATE_LABELS,
  getWeekdayLabel,
  getWeekdayShortLabel,
  type HeatmapBand,
  type OccurrenceStatus,
} from "./catalog.ts";
import {
  addDaysIso,
  formatDateLong,
  formatWeekNumberLabel,
  formatWeekRange,
  getIsoWeekday,
  getMondayOfWeekIso,
  getSemesterWeeksRecentFirst,
  isValidIsoDate,
} from "./dates.ts";
import { getOccurrenceStatus } from "./occurrences.ts";

/**
 * Mapa de calor semestral (RF-42 y RF-43).
 * Fórmula: `cumplidas ÷ (programadas − saltadas)`, donde `programadas` cuenta
 * las ocurrencias con `scheduled_date <= hoy` (incluye cumplidas, pendientes,
 * no cumplidas y saltadas; excluye futuras). Denominador cero → `Sin datos`.
 */

export type ComplianceOccurrence = {
  scheduled_date: string;
  completed_at: string | null;
  skipped_at: string | null;
};

export type ComplianceSummary = {
  cumplidas: number;
  programadas: number;
  saltadas: number;
  denominador: number;
  porcentaje: number | null;
};

export function calculateCompliance(
  occurrences: readonly ComplianceOccurrence[],
  todayIso: string,
): ComplianceSummary {
  let programadas = 0;
  let cumplidas = 0;
  let saltadas = 0;

  for (const occurrence of occurrences) {
    if (occurrence.scheduled_date > todayIso) {
      continue;
    }
    programadas += 1;
    if (occurrence.completed_at !== null) {
      cumplidas += 1;
    } else if (occurrence.skipped_at !== null) {
      saltadas += 1;
    }
  }

  const denominador = programadas - saltadas;
  const porcentaje =
    denominador <= 0
      ? null
      : Math.max(
          0,
          Math.min(100, Math.round((cumplidas / denominador) * 100)),
        );

  return { cumplidas, programadas, saltadas, denominador, porcentaje };
}

export function getComplianceBand(
  porcentaje: number | null,
): HeatmapBand {
  if (porcentaje === null) {
    return "sin_datos";
  }
  if (porcentaje <= 0) {
    return "cero";
  }
  if (porcentaje <= 66) {
    return "bajo";
  }
  if (porcentaje <= 99) {
    return "medio";
  }
  return "alto";
}

export function formatComplianceFormula(
  summary: ComplianceSummary,
): string {
  const result =
    summary.porcentaje === null ? "Sin datos" : `${summary.porcentaje} %`;
  return `${summary.cumplidas} ÷ (${summary.programadas} − ${summary.saltadas}) = ${result}`;
}

export type HeatmapWeek = {
  mondayIso: string;
  endIso: string;
  weekNumber: number;
  label: string;
  rangeLabel: string;
};

export function getHeatmapWeeks(
  semesterKey: string,
  order: "recent-first" | "chronological" = "recent-first",
): HeatmapWeek[] {
  const mondays = getSemesterWeeksRecentFirst(semesterKey);
  if (order === "chronological") {
    mondays.reverse();
  }
  return mondays.map((mondayIso) => ({
    mondayIso,
    endIso: addDaysIso(mondayIso, 6),
    weekNumber: Number(formatWeekNumberLabel(mondayIso).slice(1)),
    label: formatWeekNumberLabel(mondayIso),
    rangeLabel: formatWeekRange(mondayIso),
  }));
}

function buildWeekIndex(semesterKey: string) {
  const recentWeeks = getHeatmapWeeks(semesterKey, "recent-first");
  const weekByMonday = new Map(recentWeeks.map((week) => [week.mondayIso, week]));
  return { recentWeeks, weekByMonday };
}

function isInSemesterWeek(
  isoDate: string,
  weekByMonday: Map<string, HeatmapWeek>,
): string | null {
  if (!isValidIsoDate(isoDate)) {
    return null;
  }
  const mondayIso = getMondayOfWeekIso(isoDate);
  return weekByMonday.has(mondayIso) ? mondayIso : null;
}

export type HeatmapActivityInput = {
  id: string;
  title: string;
  kind: "fija" | "variable";
  archived_at: string | null;
};

export type HeatmapOccurrenceInput = ComplianceOccurrence & {
  id: string;
  activity_id: string;
};

export type HeatmapGeneralCell = {
  weekMondayIso: string;
  weekLabel: string;
  porcentaje: number | null;
  band: HeatmapBand;
  bandLabel: string;
  bandDescription: string;
  compliance: ComplianceSummary;
  occurrenceCount: number;
  ariaLabel: string;
};

export type HeatmapGeneralRow = {
  activityId: string;
  title: string;
  archived: boolean;
  cells: HeatmapGeneralCell[];
  summary: ComplianceSummary;
  formulaLabel: string;
};

export type HeatmapGeneralData = {
  semesterKey: string;
  weeks: HeatmapWeek[];
  rows: HeatmapGeneralRow[];
  total: ComplianceSummary;
  totalFormulaLabel: string;
  empty: boolean;
};

function buildGeneralCellAriaLabel(
  title: string,
  week: HeatmapWeek,
  compliance: ComplianceSummary,
  occurrenceCount: number,
): string {
  const base = `${title}, ${week.label} (${week.rangeLabel})`;
  if (occurrenceCount === 0 || compliance.porcentaje === null) {
    return `${base}: Sin datos`;
  }
  return `${base}: ${compliance.porcentaje} % (${compliance.cumplidas} de ${compliance.denominador} cumplidas)`;
}

/**
 * Vista general: filas = actividades fijas con ocurrencias en el semestre
 * (incluidas archivadas), columnas = semanas del semestre, recientes primero.
 */
export function getGeneralHeatmap(
  activities: readonly HeatmapActivityInput[],
  occurrences: readonly HeatmapOccurrenceInput[],
  todayIso: string,
  semesterKey: string,
): HeatmapGeneralData {
  const { recentWeeks, weekByMonday } = buildWeekIndex(semesterKey);
  const fixedIds = new Set(
    activities
      .filter((activity) => activity.kind === "fija")
      .map((activity) => activity.id),
  );

  const byActivity = new Map<string, HeatmapOccurrenceInput[]>();
  const semesterOccurrences: HeatmapOccurrenceInput[] = [];

  for (const occurrence of occurrences) {
    if (!fixedIds.has(occurrence.activity_id)) {
      continue;
    }
    const weekMonday = isInSemesterWeek(
      occurrence.scheduled_date,
      weekByMonday,
    );
    if (!weekMonday) {
      continue;
    }
    semesterOccurrences.push(occurrence);
    const list = byActivity.get(occurrence.activity_id) ?? [];
    list.push(occurrence);
    byActivity.set(occurrence.activity_id, list);
  }

  const rows: HeatmapGeneralRow[] = activities
    .filter(
      (activity) =>
        activity.kind === "fija" &&
        (byActivity.get(activity.id)?.length ?? 0) > 0,
    )
    .sort((a, b) => {
      const archivedA = a.archived_at !== null ? 1 : 0;
      const archivedB = b.archived_at !== null ? 1 : 0;
      if (archivedA !== archivedB) {
        return archivedA - archivedB;
      }
      return a.title.localeCompare(b.title, "es");
    })
    .map((activity) => {
      const activityOccurrences = byActivity.get(activity.id) ?? [];
      const cells = recentWeeks.map((week) => {
        const weekOccurrences = activityOccurrences.filter(
          (occurrence) =>
            getMondayOfWeekIso(occurrence.scheduled_date) === week.mondayIso,
        );
        const compliance = calculateCompliance(weekOccurrences, todayIso);
        const porcentaje =
          weekOccurrences.length === 0 ? null : compliance.porcentaje;
        const band = getComplianceBand(porcentaje);
        return {
          weekMondayIso: week.mondayIso,
          weekLabel: week.label,
          porcentaje,
          band,
          bandLabel: HEATMAP_BAND_LABELS[band],
          bandDescription: HEATMAP_BAND_DESCRIPTIONS[band],
          compliance,
          occurrenceCount: weekOccurrences.length,
          ariaLabel: buildGeneralCellAriaLabel(
            activity.title,
            week,
            compliance,
            weekOccurrences.length,
          ),
        } satisfies HeatmapGeneralCell;
      });
      const summary = calculateCompliance(activityOccurrences, todayIso);
      return {
        activityId: activity.id,
        title: activity.title,
        archived: activity.archived_at !== null,
        cells,
        summary,
        formulaLabel: formatComplianceFormula(summary),
      } satisfies HeatmapGeneralRow;
    });

  const total = calculateCompliance(semesterOccurrences, todayIso);

  return {
    semesterKey,
    weeks: recentWeeks,
    rows,
    total,
    totalFormulaLabel: formatComplianceFormula(total),
    empty: rows.length === 0,
  };
}

export type HeatmapActivityCellState = OccurrenceStatus | "sin_datos";

export type HeatmapActivityCell = {
  weekMondayIso: string;
  weekday: number;
  dateIso: string;
  status: HeatmapActivityCellState;
  stateLabel: string;
  occurrenceId: string | null;
  ariaLabel: string;
};

export type HeatmapActivityRow = {
  weekday: number;
  weekdayLabel: string;
  weekdayShortLabel: string;
  cells: HeatmapActivityCell[];
};

export type HeatmapActivityData = {
  activityId: string;
  title: string;
  weeks: HeatmapWeek[];
  rows: HeatmapActivityRow[];
  compliance: ComplianceSummary;
  formulaLabel: string;
  empty: boolean;
};

/**
 * Vista por actividad: filas = días de la semana con ocurrencias en el
 * semestre (incluidas fechas reprogramadas), columnas = semanas recientes
 * primero; cada casilla refleja el estado de esa fecha.
 */
export function getActivityHeatmap(
  activity: { id: string; title: string },
  occurrences: readonly HeatmapOccurrenceInput[],
  todayIso: string,
  semesterKey: string,
): HeatmapActivityData {
  const { recentWeeks, weekByMonday } = buildWeekIndex(semesterKey);

  const activityOccurrences: HeatmapOccurrenceInput[] = [];
  const byDate = new Map<string, HeatmapOccurrenceInput>();
  const weekdays = new Set<number>();

  for (const occurrence of occurrences) {
    if (occurrence.activity_id !== activity.id) {
      continue;
    }
    if (!isInSemesterWeek(occurrence.scheduled_date, weekByMonday)) {
      continue;
    }
    activityOccurrences.push(occurrence);
    byDate.set(occurrence.scheduled_date, occurrence);
    weekdays.add(getIsoWeekday(occurrence.scheduled_date));
  }

  const rows: HeatmapActivityRow[] = [...weekdays]
    .sort((a, b) => a - b)
    .map((weekday) => {
      const weekdayLabel = getWeekdayLabel(weekday);
      const cells = recentWeeks.map((week) => {
        const dateIso = addDaysIso(week.mondayIso, weekday - 1);
        const occurrence = byDate.get(dateIso) ?? null;
        const status: HeatmapActivityCellState = occurrence
          ? getOccurrenceStatus(occurrence, todayIso)
          : "sin_datos";
        const stateLabel = HEATMAP_CELL_STATE_LABELS[status];
        return {
          weekMondayIso: week.mondayIso,
          weekday,
          dateIso,
          status,
          stateLabel,
          occurrenceId: occurrence?.id ?? null,
          ariaLabel: `${weekdayLabel} ${formatDateLong(dateIso)} (${week.label}): ${stateLabel}`,
        } satisfies HeatmapActivityCell;
      });
      return {
        weekday,
        weekdayLabel,
        weekdayShortLabel: getWeekdayShortLabel(weekday),
        cells,
      } satisfies HeatmapActivityRow;
    });

  const compliance = calculateCompliance(activityOccurrences, todayIso);

  return {
    activityId: activity.id,
    title: activity.title,
    weeks: recentWeeks,
    rows,
    compliance,
    formulaLabel: formatComplianceFormula(compliance),
    empty: activityOccurrences.length === 0,
  };
}
