import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CircleAlert,
  Pencil,
} from "lucide-react";

import { getPanelContext } from "@/lib/app/panel-context";

import {
  DetailComplianceAndNotes,
  DetailMetadataSection,
} from "@/components/schedule/detail-summary";
import {
  ArchiveActivitySection,
  OccurrenceActionsCard,
} from "@/components/schedule/occurrence-actions";
import { ScheduleNotice } from "@/components/schedule/schedule-notice";
import { ScheduleSkeleton } from "@/components/schedule/schedule-skeleton";
import { loadActivityDetail } from "@/lib/schedule/data";
import { formatDayMonth, getBogotaTodayIso } from "@/lib/schedule/dates";
import { requireSchedulePage } from "@/lib/schedule/page-access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Detalle de actividad",
};

type DetalleActividadProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    fecha?: string | string[];
    aviso?: string | string[];
  }>;
};

const AVISOS_DETALLE: Record<string, string> = {
  creada: "Actividad creada en el horario familiar.",
  guardada: "Cambios guardados en la actividad.",
  reprogramada: "Fecha actualizada para esta ocurrencia.",
};

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function DetalleActividadPage({
  params,
  searchParams,
}: DetalleActividadProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<ScheduleSkeleton />}>
        <DetalleActividadContent
          params={params}
          searchParams={searchParams}
        />
      </Suspense>
    </main>
  );
}

async function DetalleActividadContent({
  params,
  searchParams,
}: DetalleActividadProps) {
  const access = await requireSchedulePage("lector");
  const { modules, profile } = await getPanelContext();
  const canViewStudy =
    profile.is_admin || modules.some((item) => item.key === "estudio");
  await io();

  const { id } = await params;
  const query = await searchParams;
  const requestedDate = firstValue(query.fecha) ?? null;
  const avisoKey = firstValue(query.aviso);
  const aviso = avisoKey ? (AVISOS_DETALLE[avisoKey] ?? null) : null;

  const todayIso = getBogotaTodayIso();
  const supabase = await createClient();
  const detail = await loadActivityDetail({
    supabase,
    activityId: id,
    requestedDate,
    todayIso,
    profileId: access.profileId,
    canEditSchedule: access.canEditSchedule,
  });

  if (!detail) {
    return (
      <ScheduleNotice
        title="No encontramos esta actividad"
        message="Es posible que el enlace sea incorrecto o que la actividad ya no esté disponible."
        href="/horario"
        linkLabel="Volver a la semana"
      />
    );
  }

  const createdIso = detail.createdAt.slice(0, 10);
  const createdYear = createdIso.slice(0, 4);
  const createdLabel =
    detail.kind === "fija"
      ? `Serie registrada el ${formatDayMonth(createdIso)} ${createdYear}`
      : `Actividad registrada el ${formatDayMonth(createdIso)} ${createdYear}`;

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Link
          href={`/horario?semana=${encodeURIComponent(detail.weekMondayIso)}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full pr-3 text-label text-on-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span className="text-label">Semana</span>
        </Link>

        {detail.canEditActivity ? (
          <Link
            href={`/horario/${detail.id}/editar`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-outline bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Pencil className="size-4" aria-hidden="true" />
            <span className="text-label">Editar</span>
          </Link>
        ) : null}
      </div>

      {aviso ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-on-surface"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{aviso}</p>
        </div>
      ) : null}

      <DetailMetadataSection detail={detail} />

      {detail.dateNotice ? (
        <ScheduleNotice
          title={
            detail.dateNotice === "invalid_date"
              ? "La fecha indicada no es válida"
              : "No hay una ocurrencia en esa fecha"
          }
          message={
            detail.dateNotice === "invalid_date"
              ? "Revisa el enlace o vuelve a la vista semanal para elegir un día válido."
              : "Esta actividad no está programada para el día consultado (o fue reprogramada a otra fecha)."
          }
          href={`/horario/${detail.id}`}
          linkLabel="Ver ocurrencia actual"
        />
      ) : (
        <OccurrenceActionsCard
          activityId={detail.id}
          kind={detail.kind}
          todayIso={detail.todayIso}
          canEditActivity={detail.canEditActivity}
          occurrence={detail.occurrence}
          isStudyManaged={detail.studySessionId !== null}
        />
      )}

      {detail.studySessionId ? (
        <section aria-label="Vínculo con Estudio bíblico">
          <article className="flex flex-col gap-3 rounded-xl bg-card-accent p-5 text-card-accent-fg">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-label">Estudio bíblico familiar</span>
                <h2 className="font-heading text-heading-sm text-balance">
                  Sesión sincronizada con el programa
                </h2>
              </div>
              <BookOpen className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            </div>
            <p className="text-body-md text-pretty">
              {canViewStudy
                ? "Esta actividad refleja la sesión armada en Estudio bíblico. Ábrela para leer las secciones, enlaces oficiales y responsables."
                : "Esta actividad refleja la sesión armada por el administrador en Estudio bíblico."}
            </p>
            {canViewStudy ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  href={`/estudio/sesion/${detail.studySessionId}`}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="text-label">Abrir programa</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                {profile.is_admin && detail.occurrence?.status !== "cumplida" ? (
                  <Link
                    href={`/estudio/sesion/${detail.studySessionId}/editar`}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span className="text-label">Editar sesión</span>
                  </Link>
                ) : null}
              </div>
            ) : null}
          </article>
        </section>
      ) : null}

      <DetailComplianceAndNotes detail={detail} />

      {detail.canArchiveActivity ? (
        <ArchiveActivitySection
          activityId={detail.id}
          createdLabel={createdLabel}
        />
      ) : null}
    </>
  );
}
