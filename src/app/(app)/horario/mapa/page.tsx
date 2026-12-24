import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { CalendarDays, Grid2X2, TrendingUp } from "lucide-react";

import { HeatmapActivity } from "@/components/schedule/heatmap-activity";
import { HeatmapSemesterSelect } from "@/components/schedule/heatmap-controls";
import { HeatmapGeneral } from "@/components/schedule/heatmap-general";
import { ModuleTabs } from "@/components/schedule/module-tabs";
import { ScheduleHeader } from "@/components/schedule/schedule-header";
import { ScheduleSkeleton } from "@/components/schedule/schedule-skeleton";
import { loadHeatmapData } from "@/lib/schedule/data";
import {
  getBogotaTodayIso,
  normalizeSemesterParam,
} from "@/lib/schedule/dates";
import { requireSchedulePage } from "@/lib/schedule/page-access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Mapa de calor — Horario semanal",
};

type HorarioMapaProps = {
  searchParams: Promise<{
    semestre?: string | string[];
    modo?: string | string[];
    actividad?: string | string[];
  }>;
};

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function HorarioMapaPage({ searchParams }: HorarioMapaProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<ScheduleSkeleton />}>
        <HorarioMapaContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function HorarioMapaContent({ searchParams }: HorarioMapaProps) {
  const access = await requireSchedulePage("lector");
  await io();

  const todayIso = getBogotaTodayIso();
  const params = await searchParams;
  const semesterKey = normalizeSemesterParam(
    firstValue(params.semestre),
    todayIso,
  );
  const mode =
    firstValue(params.modo) === "actividad" ? "actividad" : "general";
  const requestedActivityId = firstValue(params.actividad) ?? null;

  const supabase = await createClient();
  const data = await loadHeatmapData({
    supabase,
    semesterKey,
    todayIso,
    mode,
    requestedActivityId,
  });

  const totalPct = data.general.total.porcentaje;
  const summaryHeading =
    totalPct === null ? "Sin datos aún" : `${totalPct} % cumplido`;

  const activityModeHref = `/horario/mapa?semestre=${encodeURIComponent(
    data.semesterKey,
  )}&modo=actividad${
    data.selectedActivityId
      ? `&actividad=${encodeURIComponent(data.selectedActivityId)}`
      : ""
  }`;

  return (
    <>
      <div className="flex flex-col gap-3">
        <ScheduleHeader
          title="Mapa de calor"
          subtitle="Cumplimiento semestral de actividades fijas"
        />
        <ModuleTabs active="mapa" />
      </div>

      <HeatmapSemesterSelect
        semesterKey={data.semesterKey}
        options={data.semesterOptions}
        mode={data.mode}
        selectedActivityId={data.selectedActivityId}
      />

      <section aria-label="Resumen del semestre">
        <article
          style={{ boxShadow: "var(--overlay-shadow-lg)" }}
          className="flex items-center justify-between gap-3 rounded-lg border border-outline bg-surface p-5"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-label text-on-surface-variant">
              Semestre {data.semesterLabel}
            </span>
            <span className="text-heading-sm text-on-surface tabular-nums">
              {summaryHeading}
            </span>
            <span className="text-label text-on-surface-variant tabular-nums">
              {data.general.total.cumplidas} cumplidas ·{" "}
              {data.general.total.saltadas} saltadas (no castigan)
            </span>
          </div>
          <TrendingUp
            className="size-6 shrink-0 text-on-surface-variant"
            aria-hidden="true"
          />
        </article>
      </section>

      <div
        role="group"
        aria-label="Modo del mapa de calor"
        className="grid grid-cols-2 gap-1 rounded-full bg-surface-variant p-1"
      >
        <Link
          href={`/horario/mapa?semestre=${encodeURIComponent(data.semesterKey)}`}
          aria-current={data.mode === "general" ? "true" : undefined}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-3 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            data.mode === "general"
              ? "bg-primary text-on-primary"
              : "bg-transparent text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <Grid2X2 className="size-4" aria-hidden="true" />
          <span className="text-label">Vista general</span>
        </Link>
        <Link
          href={activityModeHref}
          aria-current={data.mode === "actividad" ? "true" : undefined}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-3 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            data.mode === "actividad"
              ? "bg-primary text-on-primary"
              : "bg-transparent text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <CalendarDays className="size-4" aria-hidden="true" />
          <span className="text-label">Por actividad</span>
        </Link>
      </div>

      {data.mode === "general" ? (
        <HeatmapGeneral
          data={data.general}
          canCreate={access.canEditSchedule}
        />
      ) : (
        <HeatmapActivity
          semesterKey={data.semesterKey}
          activityOptions={data.activityOptions}
          selectedActivityId={data.selectedActivityId}
          data={data.activityHeatmap}
        />
      )}
    </>
  );
}
