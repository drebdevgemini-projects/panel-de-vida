import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, CircleCheck } from "lucide-react";

import { StudyBackLink } from "@/components/study/page-header";
import { StudySkeleton } from "@/components/study/study-skeleton";
import { StudyLinks } from "@/components/study/study-links";
import { StudyNotice } from "@/components/study/notice";
import { TopicForm } from "@/components/study/topic-form";
import { createClient } from "@/lib/supabase/server";
import {
  getStudyCategoryLabel,
  STUDY_STATUS_LABELS,
} from "@/lib/study/catalog";
import { loadStudyTopic } from "@/lib/study/data";
import { formatStudyDateTime } from "@/lib/study/dates";
import { requireStudyPage } from "@/lib/study/page-access";
import { deriveTopicStatus } from "@/lib/study/plan";
import type { StudyTopicRecord } from "@/lib/study/types";
import { isValidUuid } from "@/lib/study/validators";

export const metadata: Metadata = {
  title: "Tema",
};

type TemaDetallePageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ creado?: string | string[] }>;
};

export default function TemaDetallePage({
  params,
  searchParams,
}: TemaDetallePageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<StudySkeleton message="Cargando el tema…" />}>
        <TemaDetalleContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function ReadOnlyBody({ topic }: { topic: StudyTopicRecord }) {
  return (
    <div className="flex flex-col gap-5">
      {topic.reference ? (
        <section
          aria-labelledby="tema-lectura"
          className="flex flex-col gap-1 rounded-xl bg-card-neutral p-5"
        >
          <h2 id="tema-lectura" className="text-label text-on-surface-variant">
            Lectura o cita
          </h2>
          <p className="text-body-md text-pretty text-on-surface">
            {topic.reference}
          </p>
        </section>
      ) : null}

      {topic.notes ? (
        <section
          aria-labelledby="tema-notas"
          className="flex flex-col gap-2 rounded-xl bg-card-neutral p-5"
        >
          <h2 id="tema-notas" className="text-label text-on-surface-variant">
            Notas propias
          </h2>
          <p className="whitespace-pre-line text-body-md text-pretty text-on-surface">
            {topic.notes}
          </p>
        </section>
      ) : null}

      <section
        aria-labelledby="tema-enlaces"
        className="flex flex-col gap-2 rounded-xl bg-card-neutral p-5"
      >
        <h2 id="tema-enlaces" className="text-label text-on-surface-variant">
          Enlaces oficiales de jw.org
        </h2>
        <StudyLinks links={topic.links} hideLabel />
      </section>
    </div>
  );
}

async function TemaDetalleContent({
  params,
  searchParams,
}: TemaDetallePageProps) {
  const access = await requireStudyPage("lector");
  const { id } = await params;
  const search = await searchParams;
  const createdFlag = Array.isArray(search.creado)
    ? search.creado[0]
    : search.creado;
  const justCreated = createdFlag === "1";

  if (!isValidUuid(id)) {
    return (
      <StudyNotice
        title="Tema no encontrado"
        message="El enlace no corresponde a un tema de la biblioteca."
        href="/estudio?tab=biblioteca"
        linkLabel="Volver a la biblioteca"
      />
    );
  }

  const supabase = await createClient();
  const result = await loadStudyTopic(supabase, id);

  if (!result) {
    return (
      <StudyNotice
        title="Tema no encontrado"
        message="El tema ya no está disponible en la biblioteca."
        href="/estudio?tab=biblioteca"
        linkLabel="Volver a la biblioteca"
      />
    );
  }

  const { topic, session } = result;
  const archived = topic.archivedAt !== null;
  const hasActiveSession = Boolean(session && !session.completedAt);
  const status = deriveTopicStatus({
    archivedAt: topic.archivedAt,
    hasActiveSession,
  });
  const statusLabel = STUDY_STATUS_LABELS[status];
  const categoryLabel = getStudyCategoryLabel(topic.category);

  const statusClass =
    status === "programado"
      ? "bg-primary text-on-primary"
      : status === "abordado"
        ? "border border-outline bg-surface text-on-surface-variant"
        : "border border-outline bg-surface text-on-surface";

  const canEdit = access.canEditTopics && !archived;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <StudyBackLink
          href="/estudio?tab=biblioteca"
          label="Volver a la biblioteca"
        />
        <div className="flex flex-col gap-1">
          <span className="text-label text-on-surface-variant">
            Biblioteca · {categoryLabel}
          </span>
          <h1 className="font-heading text-heading-lg text-balance text-on-surface">
            {topic.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={`rounded-full px-2.5 py-1 text-label ${statusClass}`}
            >
              {statusLabel}
            </span>
            {topic.reference ? (
              <span className="text-label text-on-surface-variant">
                Lectura: {topic.reference}
              </span>
            ) : null}
          </div>
        </div>
      </header>

      {justCreated ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface px-4 py-3 text-label text-on-surface"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="text-pretty">Tema guardado en la biblioteca.</span>
        </p>
      ) : null}

      {archived ? (
        <p
          role="status"
          className="rounded-md border border-outline bg-surface px-4 py-3 text-label text-pretty text-on-surface-variant"
        >
          Tema abordado: se conserva archivado en el historial y ya no se
          puede editar.
        </p>
      ) : null}

      {session ? (
        <section
          aria-label="Sesión del tema"
          className="flex flex-col gap-3 rounded-xl bg-card-accent p-5 text-card-accent-fg"
        >
          <div className="flex flex-col gap-1">
            <span className="text-label">
              {session.completedAt ? "Sesión abordada" : "Sesión programada"}
            </span>
            <p className="text-body-lg text-pretty">
              {formatStudyDateTime(
                session.scheduledDate,
                session.scheduledTime,
                session.scheduledEndTime,
              )}
            </p>
            <p className="text-label text-pretty">
              Semana {session.weekIndex} ·{" "}
              {session.completedAt ? "Sesión realizada" : "Pendiente"}
            </p>
          </div>
          <Link
            href={`/estudio/sesion/${session.id}`}
            prefetch={false}
            className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-primary px-5 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="text-label">Abrir programa</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </section>
      ) : null}

      {canEdit ? (
        <>
          {hasActiveSession ? (
            <p className="rounded-md border border-outline bg-surface px-4 py-3 text-label text-pretty text-on-surface-variant">
              Este tema ya está programado en una sesión; su categoría no se
              puede cambiar.
            </p>
          ) : null}
          <TopicForm
            mode="edit"
            topicId={topic.id}
            initial={{
              title: topic.title,
              category: topic.category,
              reference: topic.reference,
              notes: topic.notes,
              links: topic.links.map((link) => ({ ...link })),
            }}
            cancelHref="/estudio?tab=biblioteca"
            lockCategory={hasActiveSession}
          />
          {access.isAdmin && session && !session.completedAt ? (
            <Link
              href={`/estudio/sesion/${session.id}/editar`}
              prefetch={false}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-label">Editar sesión del tema</span>
            </Link>
          ) : null}
        </>
      ) : (
        <>
          {!archived ? (
            <p className="rounded-md border border-outline bg-surface px-4 py-3 text-label text-pretty text-on-surface-variant">
              Solo un editor o el administrador puede modificar este tema.
            </p>
          ) : null}
          <ReadOnlyBody topic={topic} />
        </>
      )}
    </div>
  );
}
