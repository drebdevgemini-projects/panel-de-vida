import Link from "next/link";

import {
  NO_DATE_LABEL,
  getActivityKindLabel,
  getDurationLabel,
  type HeatmapBand,
} from "@/lib/schedule/catalog";
import type { ActivityDetailView } from "@/lib/schedule/data";
import {
  formatDateShort,
  formatTimeRangeLabel,
} from "@/lib/schedule/dates";
import type { RecentWeekStripCell } from "@/lib/schedule/views";

function getStripCellClass(cell: RecentWeekStripCell): string {
  if (cell.allSkipped) {
    return "border border-outline bg-heatmap-skipped text-on-surface-variant";
  }
  if (cell.occurrenceCount === 0 || cell.compliance.porcentaje === null) {
    return "border border-dashed border-outline bg-heatmap-none text-on-surface-variant";
  }
  const byBand: Record<HeatmapBand, string> = {
    sin_datos:
      "border border-dashed border-outline bg-heatmap-none text-on-surface-variant",
    cero: "border border-outline bg-heatmap-zero text-on-surface-variant",
    bajo: "bg-heatmap-low text-on-surface",
    medio: "bg-heatmap-mid text-on-primary",
    alto: "bg-heatmap-high text-on-primary",
  };
  return byBand[cell.band];
}

function getInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return "?";
  }
  return (Array.from(trimmed)[0] ?? "?").toLocaleUpperCase("es-CO");
}

export function DetailMetadataSection({
  detail,
}: {
  detail: ActivityDetailView;
}) {
  const isStudy = detail.studySessionId !== null;
  const kindLabel = isStudy
    ? "Estudio bíblico"
    : getActivityKindLabel(detail.kind);
  const scheduleBadge =
    detail.kind === "fija"
      ? `${kindLabel}${detail.weekdaysLabel ? ` · ${detail.weekdaysLabel}` : ""}`
      : detail.occurrence
        ? `${kindLabel} · ${formatDateShort(detail.occurrence.scheduledDate)}`
        : `${kindLabel} · ${NO_DATE_LABEL}`;

  const timeBadge = detail.time
    ? `${formatTimeRangeLabel(detail.time, detail.durationMinutes)}${
        detail.durationMinutes
          ? ` (${getDurationLabel(detail.durationMinutes)})`
          : ""
      }`
    : "Sin hora";

  const assigneesText =
    detail.assignees.map((item) => item.displayName).join(", ") ||
    "Sin responsable";
  const firstInitial = detail.assignees[0]
    ? getInitial(detail.assignees[0].displayName)
    : "?";

  return (
    <section aria-label="Resumen de la actividad" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-surface-variant px-3 py-1 text-label text-on-surface">
          {scheduleBadge}
        </span>
        <span className="rounded-full bg-surface-variant px-3 py-1 text-label text-on-surface-variant tabular-nums">
          {timeBadge}
        </span>
        {detail.archivedAt ? (
          <span className="rounded-full border border-outline bg-surface-fog px-3 py-1 text-label text-on-surface-variant">
            Archivada
          </span>
        ) : null}
      </div>

      <h1 className="font-heading text-heading-lg text-balance text-on-surface">
        {detail.title}
      </h1>

      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-variant text-label font-medium text-on-surface"
        >
          {firstInitial}
        </span>
        <p className="text-label text-pretty text-on-surface-variant">
          {detail.assignees.length > 1 ? "Participantes" : "Responsable"}:{" "}
          <span className="text-on-surface">{assigneesText}</span>
          {isStudy
            ? " · Sincronizada con Estudio bíblico"
            : " · Puede marcarla hecha aunque sea lector"}
        </p>
      </div>
    </section>
  );
}

export function DetailComplianceAndNotes({
  detail,
}: {
  detail: ActivityDetailView;
}) {
  const pctLabel =
    detail.semesterCompliance.porcentaje === null
      ? "Sin datos"
      : `${detail.semesterCompliance.porcentaje} %`;

  return (
    <>
      {detail.kind === "fija" ? (
        <section aria-label="Cumplimiento de la serie">
          <article className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-label text-on-surface-variant">
                Cumplimiento semestral ({detail.semesterLabel})
              </span>
              <span className="text-heading-sm text-on-surface tabular-nums">
                {pctLabel}
              </span>
            </div>

            <p className="text-label text-on-surface-variant tabular-nums">
              {detail.semesterCompliance.cumplidas} cumplidas ÷ (
              {detail.semesterCompliance.programadas} programadas −{" "}
              {detail.semesterCompliance.saltadas} saltadas) = {pctLabel}
            </p>

            <div
              role="list"
              aria-label="Últimas 8 semanas, recientes primero"
              className="grid grid-cols-8 gap-1.5 pt-1"
            >
              {detail.recentStrip.map((cell) => (
                <div
                  key={cell.mondayIso}
                  role="listitem"
                  className="flex flex-col items-center gap-1"
                >
                  <span
                    role="img"
                    aria-label={cell.ariaLabel}
                    title={cell.ariaLabel}
                    className={`inline-flex h-7 w-full items-center justify-center rounded-sm text-label tabular-nums ${getStripCellClass(cell)}`}
                  >
                    {cell.allSkipped
                      ? "–"
                      : cell.compliance.porcentaje === 100
                        ? "✓"
                        : cell.compliance.porcentaje === 0
                          ? "0"
                          : ""}
                  </span>
                  <span className="text-label text-on-surface-variant tabular-nums">
                    {cell.label}
                  </span>
                </div>
              ))}
            </div>

            <Link
              href={`/horario/mapa?semestre=${encodeURIComponent(detail.semesterKey)}&modo=actividad&actividad=${encodeURIComponent(detail.id)}`}
              className="inline-flex min-h-11 items-center gap-1 self-start text-body-md text-on-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-body-md">Ver mapa completo →</span>
            </Link>
          </article>
        </section>
      ) : null}

      {detail.notes ? (
        <section aria-label="Notas de la actividad" className="flex flex-col gap-1.5">
          <h2 className="text-label font-medium text-on-surface">Notas</h2>
          <p className="text-body-md whitespace-pre-line text-pretty text-on-surface-variant">
            {detail.notes}
          </p>
        </section>
      ) : null}
    </>
  );
}
