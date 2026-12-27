import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CircleCheck } from "lucide-react";

import { CompleteSessionButton } from "@/components/study/complete-session-button";
import { StudyNotice } from "@/components/study/notice";
import { StudyPageHeader } from "@/components/study/page-header";
import { StudyLinks } from "@/components/study/study-links";
import { StudySkeleton } from "@/components/study/study-skeleton";
import { createClient } from "@/lib/supabase/server";
import { getStudyCategoryLabel } from "@/lib/study/catalog";
import { loadStudySession } from "@/lib/study/data";
import {
  formatBogotaDateFromTimestamp,
  formatStudyDateTime,
  formatWeekRange,
} from "@/lib/study/dates";
import { requireStudyPage } from "@/lib/study/page-access";
import { isValidUuid } from "@/lib/study/validators";

export const metadata: Metadata = {
  title: "Programa de estudio",
};

type SesionPageProps = {
  params: Promise<{ id: string }>;
};

export default function SesionPage({ params }: SesionPageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<StudySkeleton message="Cargando el programa…" />}>
        <SesionContent params={params} />
      </Suspense>
    </main>
  );
}

async function SesionContent({ params }: SesionPageProps) {
  const access = await requireStudyPage("lector");
  const { id } = await params;

  if (!isValidUuid(id)) {
    return (
      <StudyNotice
        title="Programa no encontrado"
        message="El enlace no corresponde a una sesión de estudio."
        href="/estudio?tab=programa"
        linkLabel="Volver al Estudio"
      />
    );
  }

  const supabase = await createClient();
  const session = await loadStudySession(supabase, id);

  if (!session) {
    return (
      <StudyNotice
        title="Programa no encontrado"
        message="La sesión ya no está disponible."
        href="/estudio?tab=programa"
        linkLabel="Volver al Estudio"
      />
    );
  }

  const categoryLabel = getStudyCategoryLabel(session.topic.category);
  const completed = session.completedAt !== null;

  return (
    <div className="flex flex-col gap-5">
      <StudyPageHeader
        backHref="/estudio?tab=programa"
        backLabel="Volver al Estudio"
        eyebrow={`Programa de estudio · Semana ${session.weekIndex}`}
        title={session.topic.title}
        description={`${categoryLabel} · ${formatStudyDateTime(
          session.scheduledDate,
          session.scheduledTime,
          session.scheduledEndTime,
        )}`}
      />

      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-2.5 py-1 text-label ${
            completed
              ? "border border-outline bg-surface text-on-surface-variant"
              : "bg-primary text-on-primary"
          }`}
        >
          {completed ? "Abordada" : "Programada"}
        </span>
        <span className="text-label text-on-surface-variant">
          Semana {session.weekIndex} · {formatWeekRange(session.weekStart)}
        </span>
      </div>

      {completed && session.completedAt ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface px-4 py-3 text-label text-on-surface"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="text-pretty">
            Sesión abordada el{" "}
            {formatBogotaDateFromTimestamp(session.completedAt)}. El tema quedó
            archivado en la biblioteca.
          </span>
        </p>
      ) : null}

      {access.isAdmin && !completed ? (
        <section
          aria-labelledby="sesion-admin-titulo"
          className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5"
        >
          <div className="flex flex-col gap-1">
            <h2
              id="sesion-admin-titulo"
              className="text-body-lg text-on-surface"
            >
              Gestión de la sesión
            </h2>
            <p className="text-label text-pretty text-on-surface-variant">
              Puedes editar el programa o marcarlo como abordado. Al hacerlo, el
              tema se archiva en la biblioteca.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Link
              href={`/estudio/sesion/${session.id}/editar`}
              prefetch={false}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-label">Editar sesión</span>
            </Link>
            <CompleteSessionButton sessionId={session.id} fullWidth />
          </div>
        </section>
      ) : null}

      <dl className="grid grid-cols-1 gap-3 rounded-xl bg-card-neutral p-5 sm:grid-cols-2">
        <div className="flex flex-col gap-0.5">
          <dt className="text-label text-on-surface-variant">Categoría</dt>
          <dd className="text-body-md text-on-surface">{categoryLabel}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-label text-on-surface-variant">Fecha</dt>
          <dd className="text-body-md text-on-surface tabular-nums">
            {formatStudyDateTime(
              session.scheduledDate,
              session.scheduledTime,
              session.scheduledEndTime,
            )}
          </dd>
        </div>
        {session.topic.reference ? (
          <div className="flex flex-col gap-0.5">
            <dt className="text-label text-on-surface-variant">
              Lectura o cita
            </dt>
            <dd className="text-body-md text-pretty text-on-surface">
              {session.topic.reference}
            </dd>
          </div>
        ) : null}
        <div className="flex flex-col gap-0.5">
          <dt className="text-label text-on-surface-variant">Semana</dt>
          <dd className="text-body-md text-on-surface">
            Semana {session.weekIndex} · {formatWeekRange(session.weekStart)}
          </dd>
        </div>
      </dl>

      {session.topic.notes ? (
        <section
          aria-labelledby="programa-notas-tema"
          className="flex flex-col gap-2 rounded-xl bg-card-neutral p-5"
        >
          <h2
            id="programa-notas-tema"
            className="text-label text-on-surface-variant"
          >
            Notas del tema
          </h2>
          <p className="whitespace-pre-line text-body-md text-pretty text-on-surface">
            {session.topic.notes}
          </p>
        </section>
      ) : null}

      {session.topic.links.length > 0 ? (
        <section
          aria-labelledby="programa-enlaces-tema"
          className="flex flex-col gap-2 rounded-xl bg-card-neutral p-5"
        >
          <h2
            id="programa-enlaces-tema"
            className="text-label text-on-surface-variant"
          >
            Enlaces oficiales del tema
          </h2>
          <StudyLinks links={session.topic.links} hideLabel />
        </section>
      ) : null}

      <section aria-label="Secciones del programa" className="flex flex-col gap-4">
        {session.sections.length === 0 ? (
          <p className="rounded-xl bg-card-neutral p-5 text-body-md text-pretty text-on-surface-variant">
            Esta sesión todavía no tiene secciones con contenido.
          </p>
        ) : (
          session.sections.map((section) => (
            <article
              key={section.type}
              aria-labelledby={`programa-seccion-${section.type}`}
              className="flex flex-col gap-3 rounded-xl border border-outline bg-surface p-5"
            >
              <h2
                id={`programa-seccion-${section.type}`}
                className="font-heading text-heading-sm text-balance text-on-surface"
              >
                {section.position}. {section.label}
              </h2>
              {section.body ? (
                <p className="whitespace-pre-line text-body-md text-pretty text-on-surface">
                  {section.body}
                </p>
              ) : null}
              {section.links.length > 0 ? (
                <StudyLinks
                  links={section.links}
                  label="Enlaces de esta sección"
                />
              ) : null}
              {section.responsibleName ? (
                <p className="text-label text-on-surface-variant">
                  Responsable: {section.responsibleName}
                </p>
              ) : null}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
