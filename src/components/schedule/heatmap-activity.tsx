import Link from "next/link";

import type { HeatmapActivitySelectOption } from "@/lib/schedule/data";
import type {
  HeatmapActivityCellState,
  HeatmapActivityData,
} from "@/lib/schedule/heatmap";

import { HeatmapActivitySelect } from "./heatmap-controls";

function getActivityCellVisual(state: HeatmapActivityCellState): {
  className: string;
  symbol: string;
} {
  switch (state) {
    case "cumplida":
      return {
        className: "bg-heatmap-high text-on-primary",
        symbol: "✓",
      };
    case "pendiente":
      return {
        className: "border-2 border-primary bg-surface text-on-surface",
        symbol: "•",
      };
    case "no_cumplida":
      return {
        className: "border border-primary bg-surface-variant text-on-surface",
        symbol: "×",
      };
    case "saltada":
      return {
        className:
          "border border-outline bg-heatmap-skipped text-on-surface-variant",
        symbol: "–",
      };
    case "futura":
      return {
        className:
          "border border-dashed border-outline bg-surface text-on-surface-variant",
        symbol: "",
      };
    case "sin_datos":
      return {
        className: "bg-heatmap-none text-disabled-ink",
        symbol: "·",
      };
  }
}

export function HeatmapActivity({
  semesterKey,
  activityOptions,
  selectedActivityId,
  data,
}: {
  semesterKey: string;
  activityOptions: readonly HeatmapActivitySelectOption[];
  selectedActivityId: string | null;
  data: HeatmapActivityData | null;
}) {
  if (!selectedActivityId || !data || activityOptions.length === 0) {
    return (
      <section
        aria-label="Sin actividades fijas para detallar"
        className="rounded-xl bg-card-neutral p-5"
      >
        <p className="text-body-md text-pretty text-on-surface-variant">
          No hay actividades fijas con historial en este semestre para mostrar
          por día.
        </p>
      </section>
    );
  }

  const pctLabel =
    data.compliance.porcentaje === null
      ? "Sin datos (—)"
      : `${data.compliance.porcentaje} %`;

  return (
    <section
      aria-label="Vista del mapa de calor por actividad"
      className="flex min-w-0 flex-col gap-4"
    >
      <HeatmapActivitySelect
        semesterKey={semesterKey}
        selectedActivityId={selectedActivityId}
        options={activityOptions}
      />

      <div
        aria-label="Leyenda de estados por día"
        className="flex flex-wrap items-center gap-x-3 gap-y-1.5"
      >
        <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
          <span
            aria-hidden="true"
            className="inline-flex size-5 items-center justify-center rounded-sm bg-heatmap-high text-label text-on-primary"
          >
            ✓
          </span>
          <span className="text-label">Cumplida</span>
        </span>
        <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
          <span
            aria-hidden="true"
            className="inline-flex size-5 items-center justify-center rounded-sm border-2 border-primary bg-surface text-label text-on-surface"
          >
            •
          </span>
          <span className="text-label">Pendiente</span>
        </span>
        <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
          <span
            aria-hidden="true"
            className="inline-flex size-5 items-center justify-center rounded-sm border border-primary bg-surface-variant text-label text-on-surface"
          >
            ×
          </span>
          <span className="text-label">No cumplida</span>
        </span>
        <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
          <span
            aria-hidden="true"
            className="inline-flex size-5 items-center justify-center rounded-sm border border-outline bg-heatmap-skipped text-label text-on-surface-variant"
          >
            –
          </span>
          <span className="text-label">Saltada</span>
        </span>
        <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
          <span
            aria-hidden="true"
            className="inline-flex size-5 items-center justify-center rounded-sm border border-dashed border-outline bg-surface text-label text-on-surface-variant"
          />
          <span className="text-label">Futura</span>
        </span>
      </div>

      <div className="w-full overflow-x-auto rounded-xl bg-surface-variant p-4">
        <div
          role="table"
          aria-label={`Detalle semanal de ${data.title}`}
          className="flex min-w-max flex-col gap-2.5"
        >
          <div role="row" className="flex items-center gap-2">
            <span
              role="columnheader"
              className="w-14 shrink-0 text-label text-on-surface-variant"
            >
              Día
            </span>
            {data.weeks.map((week) => (
              <span
                key={week.mondayIso}
                role="columnheader"
                title={week.rangeLabel}
                className="w-8 shrink-0 text-center text-label text-on-surface-variant tabular-nums"
              >
                {week.label}
              </span>
            ))}
          </div>

          {data.rows.map((row) => (
            <div
              key={row.weekday}
              role="row"
              className="flex items-center gap-2"
            >
              <span
                role="rowheader"
                className="w-14 shrink-0 text-label text-on-surface"
              >
                {row.weekdayShortLabel}
              </span>
              {row.cells.map((cell) => {
                const visual = getActivityCellVisual(cell.status);
                return (
                  <span
                    key={cell.dateIso}
                    role="cell"
                    aria-label={cell.ariaLabel}
                    title={cell.ariaLabel}
                    className={`inline-flex size-8 shrink-0 items-center justify-center rounded-sm text-label tabular-nums ${visual.className}`}
                  >
                    <span aria-hidden="true">{visual.symbol}</span>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <p className="text-label text-pretty text-on-surface-variant tabular-nums">
        {data.title}: {data.compliance.cumplidas} cumplidas ÷ (
        {data.compliance.programadas} programadas − {data.compliance.saltadas}{" "}
        saltadas) = {pctLabel}. Editar la serie solo afecta hacia adelante.
      </p>

      <Link
        href={`/horario/${data.activityId}`}
        className="inline-flex min-h-11 items-center gap-1 self-start text-body-md text-on-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span className="text-body-md">Ver detalle de la actividad →</span>
      </Link>
    </section>
  );
}
