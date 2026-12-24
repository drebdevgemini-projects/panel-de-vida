import { formatDateShort, formatTimeLabel } from "./dates.ts";
import { timeToMinutes } from "./occurrences.ts";

/**
 * Cruces de horario (RF-31): dos ocurrencias visibles del mismo día se
 * superponen en su intervalo [inicio, inicio + duración) —sin duración se
 * compara solo la hora de inicio— y comparten al menos un responsable.
 * Actividades sin hora nunca generan cruce.
 */

export type ConflictOccurrence = {
  id: string;
  activity_id: string;
  title?: string;
  scheduled_date: string;
  time: string | null;
  duration_minutes: number | null;
};

export type ConflictAssignee = {
  profileId: string;
  displayName: string;
};

export type ConflictAssigneeMap = Record<
  string,
  readonly ConflictAssignee[] | undefined
>;

export type ConflictRange = {
  dateFrom?: string;
  dateTo?: string;
};

export type ScheduleConflict = {
  date: string;
  startTime: string;
  occurrenceIds: [string, string];
  activityIds: [string, string];
  titles: [string, string];
  sharedAssignees: ConflictAssignee[];
  message: string;
};

function intervalsOverlap(
  startA: number,
  durationA: number,
  startB: number,
  durationB: number,
): boolean {
  if (durationA > 0 && durationB > 0) {
    return startA < startB + durationB && startB < startA + durationA;
  }
  if (durationA > 0) {
    return startA <= startB && startB < startA + durationA;
  }
  if (durationB > 0) {
    return startB <= startA && startA < startB + durationB;
  }
  return startA === startB;
}

function getSharedAssignees(
  assigneesA: readonly ConflictAssignee[] | undefined,
  assigneesB: readonly ConflictAssignee[] | undefined,
): ConflictAssignee[] {
  if (!assigneesA || !assigneesB) {
    return [];
  }
  const idsB = new Set(assigneesB.map((assignee) => assignee.profileId));
  const seen = new Set<string>();
  const shared: ConflictAssignee[] = [];
  for (const assignee of assigneesA) {
    if (idsB.has(assignee.profileId) && !seen.has(assignee.profileId)) {
      seen.add(assignee.profileId);
      shared.push(assignee);
    }
  }
  return shared;
}

function formatConflictMessage({
  date,
  startTime,
  titles,
  sharedAssignees,
}: Pick<
  ScheduleConflict,
  "date" | "startTime" | "titles" | "sharedAssignees"
>): string {
  const timeLabel = formatTimeLabel(startTime) || startTime;
  const names = sharedAssignees.map((item) => item.displayName).join(", ");
  return `${formatDateShort(date)}, ${timeLabel}: «${titles[0]}» y «${titles[1]}» coinciden con ${names}.`;
}

export function findConflicts(
  occurrences: readonly ConflictOccurrence[],
  assigneesByActivity: ConflictAssigneeMap,
  range: ConflictRange = {},
): ScheduleConflict[] {
  const candidates = occurrences
    .map((occurrence) => {
      const startMinutes = timeToMinutes(occurrence.time);
      if (
        startMinutes === null ||
        (range.dateFrom && occurrence.scheduled_date < range.dateFrom) ||
        (range.dateTo && occurrence.scheduled_date > range.dateTo)
      ) {
        return null;
      }
      return {
        occurrence,
        startMinutes,
        duration: Math.max(0, occurrence.duration_minutes ?? 0),
      };
    })
    .filter(
      (
        item,
      ): item is {
        occurrence: ConflictOccurrence;
        startMinutes: number;
        duration: number;
      } => item !== null,
    )
    .sort((a, b) => {
      if (a.occurrence.scheduled_date !== b.occurrence.scheduled_date) {
        return a.occurrence.scheduled_date < b.occurrence.scheduled_date
          ? -1
          : 1;
      }
      if (a.startMinutes !== b.startMinutes) {
        return a.startMinutes - b.startMinutes;
      }
      return (a.occurrence.title ?? "").localeCompare(
        b.occurrence.title ?? "",
        "es",
      );
    });

  const conflicts: ScheduleConflict[] = [];

  for (let index = 0; index < candidates.length; index += 1) {
    const a = candidates[index];
    for (let other = index + 1; other < candidates.length; other += 1) {
      const b = candidates[other];
      if (a.occurrence.scheduled_date !== b.occurrence.scheduled_date) {
        continue;
      }
      const shared = getSharedAssignees(
        assigneesByActivity[a.occurrence.activity_id],
        assigneesByActivity[b.occurrence.activity_id],
      );
      if (shared.length === 0) {
        continue;
      }
      if (
        !intervalsOverlap(
          a.startMinutes,
          a.duration,
          b.startMinutes,
          b.duration,
        )
      ) {
        continue;
      }
      const startTime = a.occurrence.time ?? "";
      const titles: [string, string] = [
        a.occurrence.title ?? "Actividad",
        b.occurrence.title ?? "Actividad",
      ];
      const conflict: ScheduleConflict = {
        date: a.occurrence.scheduled_date,
        startTime,
        occurrenceIds: [a.occurrence.id, b.occurrence.id],
        activityIds: [a.occurrence.activity_id, b.occurrence.activity_id],
        titles,
        sharedAssignees: shared,
        message: "",
      };
      conflict.message = formatConflictMessage(conflict);
      conflicts.push(conflict);
    }
  }

  return conflicts;
}
