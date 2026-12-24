import {
  HEATMAP_BAND_LABELS,
  type HeatmapBand,
  type ScheduleActivityKind,
} from "./catalog.ts";
import {
  findConflicts,
  type ConflictAssignee,
  type ConflictAssigneeMap,
  type ConflictOccurrence,
  type ScheduleConflict,
} from "./conflicts.ts";
import {
  addDaysIso,
  daysBetweenIso,
  formatWeekNumberLabel,
  formatWeekRange,
  getIsoWeekday,
  getMondayOfWeekIso,
  getWeekDays,
  getWeekEndIso,
  isValidIsoDate,
} from "./dates.ts";
import {
  calculateCompliance,
  getComplianceBand,
  type ComplianceOccurrence,
  type ComplianceSummary,
} from "./heatmap.ts";
import { isOccurrenceWithinWindow } from "./occurrences.ts";

export type PreviousWeekSummaryInput = ComplianceOccurrence & {
  archived?: boolean;
};

export type PreviousWeekSummary = {
  mondayIso: string;
  endIso: string;
  weekLabel: string;
  rangeLabel: string;
  total: number;
  cumplidas: number;
  pasanAEstaSemana: number;
};

/**
 * Resumen de la semana inmediatamente anterior a la semana actual (RF-41).
 * Cuenta ocurrencias cumplidas en esa semana y las no cumplidas/no saltadas
 * de actividades activas que aún están dentro de su ventana de 7 días.
 */
export function summarizePreviousWeek(
  occurrences: readonly PreviousWeekSummaryInput[],
  todayIso: string,
): PreviousWeekSummary {
  const currentMonday = getMondayOfWeekIso(todayIso);
  const mondayIso = addDaysIso(currentMonday, -7);
  const endIso = addDaysIso(currentMonday, -1);

  let total = 0;
  let cumplidas = 0;
  let pasanAEstaSemana = 0;

  for (const occurrence of occurrences) {
    if (
      occurrence.scheduled_date < mondayIso ||
      occurrence.scheduled_date > endIso
    ) {
      continue;
    }
    total += 1;
    if (occurrence.completed_at !== null) {
      cumplidas += 1;
    } else if (
      occurrence.skipped_at === null &&
      !occurrence.archived &&
      isOccurrenceWithinWindow(occurrence.scheduled_date, todayIso)
    ) {
      pasanAEstaSemana += 1;
    }
  }

  return {
    mondayIso,
    endIso,
    weekLabel: formatWeekNumberLabel(mondayIso),
    rangeLabel: formatWeekRange(mondayIso),
    total,
    cumplidas,
    pasanAEstaSemana,
  };
}

export function formatPreviousWeekSummaryText(
  summary: PreviousWeekSummary,
): string {
  if (summary.total === 0) {
    return "Sin actividades registradas en la semana anterior";
  }
  const cumplidasLabel =
    summary.cumplidas === 1
      ? "1 cumplida"
      : `${summary.cumplidas} cumplidas`;
  const pasanLabel =
    summary.pasanAEstaSemana === 1
      ? "1 puede pasar a esta semana"
      : `${summary.pasanAEstaSemana} pueden pasar a esta semana`;
  return `${cumplidasLabel} · ${pasanLabel}`;
}

export type RecentWeekStripCell = {
  mondayIso: string;
  endIso: string;
  label: string;
  rangeLabel: string;
  isCurrentWeek: boolean;
  occurrenceCount: number;
  allSkipped: boolean;
  compliance: ComplianceSummary;
  band: HeatmapBand;
  bandLabel: string;
  ariaLabel: string;
};

/**
 * Mini tira de las últimas `weekCount` semanas (por defecto 8), recientes
 * primero, terminando en la semana actual de Bogotá (RF-35).
 */
export function buildRecentWeeksStrip(
  occurrences: readonly ComplianceOccurrence[],
  todayIso: string,
  weekCount = 8,
): RecentWeekStripCell[] {
  const currentMonday = getMondayOfWeekIso(todayIso);
  const cells: RecentWeekStripCell[] = [];

  for (let offset = 0; offset < weekCount; offset += 1) {
    const mondayIso = addDaysIso(currentMonday, -7 * offset);
    const endIso = getWeekEndIso(mondayIso);
    const label = formatWeekNumberLabel(mondayIso);
    const rangeLabel = formatWeekRange(mondayIso);

    const weekOccurrences = occurrences.filter(
      (occ) => occ.scheduled_date >= mondayIso && occ.scheduled_date <= endIso,
    );
    const compliance = calculateCompliance(weekOccurrences, todayIso);
    const allSkipped =
      weekOccurrences.length > 0 &&
      compliance.programadas > 0 &&
      compliance.saltadas === compliance.programadas;
    const porcentaje =
      weekOccurrences.length === 0 ? null : compliance.porcentaje;
    const band = getComplianceBand(porcentaje);
    const bandLabel = allSkipped ? "Saltada" : HEATMAP_BAND_LABELS[band];

    let ariaLabel = `${label} (${rangeLabel}): Sin datos`;
    if (allSkipped) {
      ariaLabel = `${label} (${rangeLabel}): Saltada`;
    } else if (porcentaje !== null) {
      ariaLabel = `${label} (${rangeLabel}): ${porcentaje} % (${compliance.cumplidas} de ${compliance.denominador} cumplidas)`;
    } else if (weekOccurrences.length > 0 && mondayIso === currentMonday) {
      ariaLabel = `${label} (${rangeLabel}): En curso`;
    }

    cells.push({
      mondayIso,
      endIso,
      label,
      rangeLabel,
      isCurrentWeek: offset === 0,
      occurrenceCount: weekOccurrences.length,
      allSkipped,
      compliance,
      band,
      bandLabel,
      ariaLabel,
    });
  }

  return cells;
}

export type DetailDateNotice = "invalid_date" | "not_found_for_date" | null;

/**
 * Selecciona la ocurrencia objetivo para `/horario/[id]?fecha=YYYY-MM-DD` (RF-35).
 * Nunca lanza ante fechas inválidas o ausentes: devuelve `dateNotice` para mostrar
 * un aviso claro con enlace a la semana.
 */
export function selectDetailOccurrence<T extends { scheduled_date: string }>(
  occurrences: readonly T[],
  requestedDate: string | null | undefined,
  todayIso: string,
): {
  occurrence: T | null;
  dateNotice: DetailDateNotice;
} {
  const trimmed = requestedDate?.trim() ?? "";
  if (trimmed.length > 0) {
    if (!isValidIsoDate(trimmed)) {
      return { occurrence: null, dateNotice: "invalid_date" };
    }
    const exact =
      occurrences.find((occ) => occ.scheduled_date === trimmed) ?? null;
    if (!exact) {
      return { occurrence: null, dateNotice: "not_found_for_date" };
    }
    return { occurrence: exact, dateNotice: null };
  }

  if (occurrences.length === 0) {
    return { occurrence: null, dateNotice: null };
  }

  const sorted = [...occurrences].sort((a, b) =>
    a.scheduled_date < b.scheduled_date
      ? -1
      : a.scheduled_date > b.scheduled_date
        ? 1
        : 0,
  );

  const onToday =
    sorted.find((occ) => occ.scheduled_date === todayIso) ?? null;
  if (onToday) {
    return { occurrence: onToday, dateNotice: null };
  }

  const mondayIso = getMondayOfWeekIso(todayIso);
  const sundayIso = getWeekEndIso(mondayIso);
  const inCurrentWeek = sorted.filter(
    (occ) => occ.scheduled_date >= mondayIso && occ.scheduled_date <= sundayIso,
  );

  if (inCurrentWeek.length > 0) {
    const upcomingInWeek = inCurrentWeek.find(
      (occ) => occ.scheduled_date > todayIso,
    );
    if (upcomingInWeek) {
      return { occurrence: upcomingInWeek, dateNotice: null };
    }
    return {
      occurrence: inCurrentWeek[inCurrentWeek.length - 1] ?? null,
      dateNotice: null,
    };
  }

  let closest = sorted[0]!;
  let bestDistance = Math.abs(daysBetweenIso(todayIso, closest.scheduled_date));
  for (const occ of sorted.slice(1)) {
    const distance = Math.abs(daysBetweenIso(todayIso, occ.scheduled_date));
    if (
      distance < bestDistance ||
      (distance === bestDistance && occ.scheduled_date >= todayIso)
    ) {
      closest = occ;
      bestDistance = distance;
    }
  }

  return { occurrence: closest, dateNotice: null };
}

export type DraftActivityConflictInput = {
  title: string;
  kind: ScheduleActivityKind;
  weekdays: readonly number[];
  scheduledDate: string;
  noDate: boolean;
  time: string;
  durationMinutes: number | null;
  assignees: readonly ConflictAssignee[];
};

const DRAFT_ACTIVITY_ID = "__draft_activity__";

/**
 * Previsualiza en vivo los cruces de horario que generaría el borrador del
 * formulario en la semana en curso (RF-31).
 */
export function previewDraftConflicts({
  draft,
  weekMondayIso,
  effectiveStartIso,
  existingOccurrences,
  existingAssignees,
}: {
  draft: DraftActivityConflictInput;
  weekMondayIso: string;
  effectiveStartIso: string;
  existingOccurrences: readonly ConflictOccurrence[];
  existingAssignees: ConflictAssigneeMap;
}): ScheduleConflict[] {
  const trimmedTime = draft.time.trim();
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(trimmedTime)) {
    return [];
  }
  if (draft.assignees.length === 0) {
    return [];
  }

  const weekEndIso = getWeekEndIso(weekMondayIso);
  const title = draft.title.trim() || "Esta actividad";
  const draftOccurrences: ConflictOccurrence[] = [];

  if (draft.kind === "fija") {
    if (draft.weekdays.length === 0) {
      return [];
    }
    const weekdaySet = new Set(draft.weekdays);
    for (const dayIso of getWeekDays(weekMondayIso)) {
      if (dayIso < effectiveStartIso) {
        continue;
      }
      if (weekdaySet.has(getIsoWeekday(dayIso))) {
        draftOccurrences.push({
          id: `${DRAFT_ACTIVITY_ID}:${dayIso}`,
          activity_id: DRAFT_ACTIVITY_ID,
          title,
          scheduled_date: dayIso,
          time: trimmedTime,
          duration_minutes: draft.durationMinutes,
        });
      }
    }
  } else {
    if (draft.noDate) {
      return [];
    }
    const dateIso = draft.scheduledDate.trim();
    if (
      !isValidIsoDate(dateIso) ||
      dateIso < weekMondayIso ||
      dateIso > weekEndIso
    ) {
      return [];
    }
    draftOccurrences.push({
      id: `${DRAFT_ACTIVITY_ID}:${dateIso}`,
      activity_id: DRAFT_ACTIVITY_ID,
      title,
      scheduled_date: dateIso,
      time: trimmedTime,
      duration_minutes: draft.durationMinutes,
    });
  }

  if (draftOccurrences.length === 0) {
    return [];
  }

  const mergedAssignees: ConflictAssigneeMap = {
    ...existingAssignees,
    [DRAFT_ACTIVITY_ID]: draft.assignees,
  };

  return findConflicts(
    [...existingOccurrences, ...draftOccurrences],
    mergedAssignees,
    { dateFrom: weekMondayIso, dateTo: weekEndIso },
  ).filter(
    (conflict) =>
      conflict.activityIds[0] === DRAFT_ACTIVITY_ID ||
      conflict.activityIds[1] === DRAFT_ACTIVITY_ID,
  );
}
