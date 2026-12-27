import Link from "next/link";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  MinusCircle,
  Repeat,
  XCircle,
} from "lucide-react";

import {
  OCCURRENCE_STATUS_LABELS,
  getActivityKindLabel,
  type OccurrenceStatus,
} from "@/lib/schedule/catalog";
import { formatTimeRangeLabel } from "@/lib/schedule/dates";
import { getOccurrenceStatus } from "@/lib/schedule/occurrences";
import type { ScheduleOccurrenceView } from "@/lib/schedule/types";

const STATUS_ICONS: Record<OccurrenceStatus, typeof Circle> = {
  cumplida: CheckCircle2,
  saltada: MinusCircle,
  pendiente: Circle,
  no_cumplida: XCircle,
  futura: Clock,
};

export function OccurrenceCard({
  occurrence,
  todayIso,
}: {
  occurrence: ScheduleOccurrenceView;
  todayIso: string;
}) {
  const status = getOccurrenceStatus(occurrence, todayIso);
  const statusLabel = OCCURRENCE_STATUS_LABELS[status];
  const StatusIcon = STATUS_ICONS[status];
  const isStudy = occurrence.studySessionId !== null;
  const kindLabel = isStudy
    ? "Estudio bíblico"
    : getActivityKindLabel(occurrence.kind);
  const timeLabel = formatTimeRangeLabel(
    occurrence.time,
    occurrence.durationMinutes,
  );
  const assigneeNames =
    occurrence.assignees.map((item) => item.displayName).join(", ") ||
    "Sin responsable";
  const KindIcon = isStudy
    ? BookOpen
    : occurrence.kind === "fija"
      ? Repeat
      : Calendar;

  const surfaceClass =
    occurrence.kind === "fija"
      ? "bg-occurrence-fixed border border-occurrence-fixed-border"
      : "bg-occurrence-variable border border-occurrence-variable-border";

  return (
    <Link
      href={`/horario/${occurrence.activityId}?fecha=${encodeURIComponent(occurrence.scheduled_date)}`}
      className={`flex min-h-16 items-center justify-between gap-3 rounded-xl p-4 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${surfaceClass}`}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-body-md text-on-surface ${
              status === "cumplida" ? "line-through" : ""
            }`}
          >
            {occurrence.title}
          </span>
        </div>
        <span className="text-label text-on-surface-variant tabular-nums">
          {timeLabel} · {kindLabel} · {assigneeNames}
        </span>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-label text-on-surface">
          <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="text-label">{statusLabel}</span>
        </span>
        <span
          className="inline-flex items-center gap-1 text-label text-on-surface-variant"
          aria-label={isStudy ? "Sesión de Estudio bíblico" : `Actividad ${kindLabel.toLowerCase()}`}
        >
          <KindIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only">{kindLabel}</span>
        </span>
      </div>
    </Link>
  );
}
