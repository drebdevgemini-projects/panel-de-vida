import Link from "next/link";
import { Plus } from "lucide-react";

import type { HeatmapBand } from "@/lib/schedule/catalog";
import type {
  HeatmapGeneralCell,
  HeatmapGeneralData,
} from "@/lib/schedule/heatmap";

function getGeneralCellVisual(cell: HeatmapGeneralCell): {
  className: string;
  symbol: string;
} {
  const allSkipped =
    cell.occurrenceCount > 0 &&
    cell.compliance.programadas > 0 &&
    cell.compliance.saltadas === cell.compliance.programadas;

  if (allSkipped) {
    return {
      className:
        "border border-outline bg-heatmap-skipped text-on-surface-variant",
      symbol: "–",
    };
  }

  const byBand: Record<HeatmapBand, { className: string; symbol: string }> = {
    sin_datos: {
      className:
        "border border-dashed border-outline bg-heatmap-none text-disabled-ink",
      symbol: "—",
    },
    cero: {
      className: "border border-outline bg-heatmap-zero text-on-surface",
      symbol: "0",
    },
    bajo: {
      className: "bg-heatmap-low text-on-surface",
      symbol: "·",
    },
    medio: {
      className: "bg-heatmap-mid text-on-primary",
      symbol: "+",
    },
    alto: {
      className: "bg-heatmap-high text-on-primary",
      symbol: "✓",
    },
  };

  return byBand[cell.band];
}

export function HeatmapGeneral({
  data,
  canCreate,
}: {
  data: HeatmapGeneralData;
  canCreate: boolean;
}) {
  if (data.empty) {
    return (
      <section
        aria-label="Sin actividades fijas en el semestre"
        className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5"
      >
        <h2 className="text-body-lg text-on-surface">
          Sin datos en este semestre
        </h2>
        <p className="text-body-md text-pretty text-on-surface-variant">
          Aún no hay actividades fijas con ocurrencias en el semestre elegido.
          El mapa de calor registra únicamente las actividades que se repiten
          por días de la semana.
        </p>
        {canCreate ? (
          <Link
            href="/horario/nueva"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 self-start rounded-full border border-primary bg-primary px-4 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="text-label">Crear actividad fija</span>
          </Link>
        ) : null}
      </section>
    );
  }

  return (
    <section
      aria-label="Vista general del mapa de calor"
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="flex flex-col gap-2">
        <span className="text-label text-on-surface-variant">
          Semanas recientes primero →
        </span>

        <div
          aria-label="Escala de cumplimiento"
          className="flex flex-wrap items-center gap-x-3 gap-y-1.5"
        >
          <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
            <span
              aria-hidden="true"
              className="inline-flex size-5 items-center justify-center rounded-sm border border-dashed border-outline bg-heatmap-none text-label text-disabled-ink"
            >
              —
            </span>
            <span className="text-label">Sin datos</span>
          </span>
          <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
            <span
              aria-hidden="true"
              className="inline-flex size-5 items-center justify-center rounded-sm border border-outline bg-heatmap-zero text-label text-on-surface"
            >
              0
            </span>
            <span className="text-label">0 %</span>
          </span>
          <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
            <span
              aria-hidden="true"
              className="inline-flex size-5 items-center justify-center rounded-sm bg-heatmap-low text-label text-on-surface"
            >
              ·
            </span>
            <span className="text-label">1–66 %</span>
          </span>
          <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
            <span
              aria-hidden="true"
              className="inline-flex size-5 items-center justify-center rounded-sm bg-heatmap-mid text-label text-on-primary"
            >
              +
            </span>
            <span className="text-label">67–99 %</span>
          </span>
          <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
            <span
              aria-hidden="true"
              className="inline-flex size-5 items-center justify-center rounded-sm bg-heatmap-high text-label text-on-primary"
            >
              ✓
            </span>
            <span className="text-label">100 %</span>
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto rounded-xl bg-surface-variant p-4">
        <div
          role="table"
          aria-label="Cumplimiento semanal por actividad fija"
          className="flex min-w-max flex-col gap-2"
        >
          <div role="row" className="flex items-center gap-2">
            <span
              role="columnheader"
              className="w-36 shrink-0 text-label text-on-surface-variant"
            >
              Actividad
            </span>
            {data.weeks.map((week) => (
              <span
                key={week.mondayIso}
                role="columnheader"
                title={week.rangeLabel}
                className="w-7 shrink-0 text-center text-label text-on-surface-variant tabular-nums"
              >
                {week.label}
              </span>
            ))}
          </div>

          {data.rows.map((row) => (
            <Link
              key={row.activityId}
              role="row"
              href={`/horario/mapa?semestre=${encodeURIComponent(data.semesterKey)}&modo=actividad&actividad=${encodeURIComponent(row.activityId)}`}
              className="flex min-h-11 items-center gap-2 rounded-md py-1 transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span
                role="rowheader"
                className="flex w-36 shrink-0 flex-col pr-1"
              >
                <span className="truncate text-label text-on-surface">
                  {row.title}
                </span>
                <span className="text-label text-on-surface-variant tabular-nums">
                  {row.summary.porcentaje === null
                    ? "Sin datos"
                    : `${row.summary.porcentaje} %`}
                  {row.archived ? " · archivada" : ""}
                </span>
              </span>

              {row.cells.map((cell) => {
                const visual = getGeneralCellVisual(cell);
                return (
                  <span
                    key={cell.weekMondayIso}
                    role="cell"
                    aria-label={cell.ariaLabel}
                    title={cell.ariaLabel}
                    className={`inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-label tabular-nums ${visual.className}`}
                  >
                    <span aria-hidden="true">{visual.symbol}</span>
                  </span>
                );
              })}
            </Link>
          ))}
        </div>
      </div>

      <p className="text-label text-pretty text-on-surface-variant">
        Toca una fila para ver sus días programados. Lo que no se marque en 7
        días queda como no cumplido; lo saltado no penaliza el porcentaje.
      </p>
    </section>
  );
}
