import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { ArrowLeft } from "lucide-react";

import { ActivityForm } from "@/components/schedule/activity-form";
import { ScheduleNotice } from "@/components/schedule/schedule-notice";
import { ScheduleSkeleton } from "@/components/schedule/schedule-skeleton";
import { loadActivityFormContext } from "@/lib/schedule/data";
import { getBogotaTodayIso } from "@/lib/schedule/dates";
import { requireSchedulePage } from "@/lib/schedule/page-access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Editar actividad",
};

type EditarActividadProps = {
  params: Promise<{ id: string }>;
};

export default function EditarActividadPage({ params }: EditarActividadProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<ScheduleSkeleton />}>
        <EditarActividadContent params={params} />
      </Suspense>
    </main>
  );
}

async function EditarActividadContent({ params }: EditarActividadProps) {
  await requireSchedulePage("editor");
  await io();

  const { id } = await params;
  const todayIso = getBogotaTodayIso();
  const supabase = await createClient();
  const context = await loadActivityFormContext({
    supabase,
    todayIso,
    activityId: id,
  });

  if (!context || !context.initialValues) {
    return (
      <ScheduleNotice
        title="No encontramos esta actividad"
        message="Revisa el enlace o regresa al horario de la semana."
        href="/horario"
        linkLabel="Volver al horario"
      />
    );
  }

  if (context.studySessionId) {
    return (
      <ScheduleNotice
        title="Sesión de Estudio bíblico"
        message="Esta actividad se sincroniza automáticamente con Estudio bíblico. Edita su fecha, horario o secciones desde el programa de estudio."
        href={`/estudio/sesion/${context.studySessionId}`}
        linkLabel="Abrir programa de estudio"
      />
    );
  }

  if (context.isArchived) {
    return (
      <ScheduleNotice
        title="Esta actividad está archivada"
        message="Las actividades eliminadas conservan su historial en el mapa de calor y no admiten nuevas ediciones."
        href={`/horario/${id}`}
        linkLabel="Volver al detalle"
      />
    );
  }

  if (context.isVariableLocked) {
    return (
      <ScheduleNotice
        title="Actividad en solo lectura"
        message="Esta actividad variable ya fue cumplida, saltada o cerró su ventana de 7 días."
        href={`/horario/${id}`}
        linkLabel="Volver al detalle"
      />
    );
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b border-outline pb-3">
        <Link
          href={`/horario/${id}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full pr-3 text-label text-on-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span className="text-label">Detalle</span>
        </Link>
        <span className="text-label text-on-surface-variant">Edición</span>
      </div>

      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          Editar actividad
        </h1>
        <p className="text-label text-on-surface-variant">
          Horario compartido de la familia
        </p>
      </header>

      <ActivityForm
        mode="edit"
        context={context}
        cancelHref={`/horario/${id}`}
      />
    </>
  );
}
