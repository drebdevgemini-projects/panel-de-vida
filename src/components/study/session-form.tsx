"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { CircleAlert, LoaderCircle } from "lucide-react";

import { saveSessionAction } from "@/app/actions/study/save-session";
import { Button } from "@/components/ui/button";
import { useCreateFormResetKey } from "@/lib/app/use-reset-on-revisit";
import {
  getStudyCategoryLabel,
  STUDY_SECTIONS,
  type StudyCategory,
  type StudySectionType,
} from "@/lib/study/catalog";
import type { StudyPersonOption } from "@/lib/study/types";
import {
  INITIAL_SESSION_FORM_STATE,
  type SessionFormState,
} from "@/lib/study/state";

import {
  studyFieldErrorClassName,
  studyInputClassName,
  studyLabelClassName,
  studySelectClassName,
  studyTextareaClassName,
} from "./form-styles";
import { LinksEditor, type StudyLinkDraft } from "./links-editor";

type SectionDraft = {
  body: string;
  links: StudyLinkDraft[];
  responsibleId: string;
};

type SectionsDraft = Record<StudySectionType, SectionDraft>;

export type SessionFormInitial = {
  sessionId: string;
  topicId: string;
  scheduledDate: string;
  scheduledTime: string;
  scheduledEndTime: string;
  sections: Partial<Record<StudySectionType, SectionDraft>>;
};

type SessionFormProps = {
  mode: "create" | "edit";
  planWeekId: string;
  weekLabel: string;
  monthLabel: string;
  category: StudyCategory;
  defaultDate: string;
  minDate: string;
  maxDate: string;
  candidates: Array<{
    id: string;
    title: string;
    reference: string | null;
  }>;
  people: StudyPersonOption[];
  initial?: SessionFormInitial;
};

function createInitialSections(initial?: SessionFormInitial): SectionsDraft {
  const build = (type: StudySectionType): SectionDraft => {
    const section = initial?.sections[type];
    return {
      body: section?.body ?? "",
      links: section?.links ? section.links.map((link) => ({ ...link })) : [],
      responsibleId: section?.responsibleId ?? "",
    };
  };
  return {
    discurso_video: build("discurso_video"),
    preguntas: build("preguntas"),
    interactivo: build("interactivo"),
  };
}

export function SessionForm(props: SessionFormProps) {
  const { formKey } = useCreateFormResetKey(props.mode === "create");
  return (
    <SessionFormInner
      key={`${props.mode}:${props.initial?.sessionId ?? props.planWeekId}:${formKey}`}
      {...props}
    />
  );
}

function SessionFormInner({
  mode,
  planWeekId,
  weekLabel,
  monthLabel,
  category,
  defaultDate,
  minDate,
  maxDate,
  candidates,
  people,
  initial,
}: SessionFormProps) {
  const [state, formAction, isPending] = useActionState<
    SessionFormState,
    FormData
  >(saveSessionAction, INITIAL_SESSION_FORM_STATE);

  const [topicId, setTopicId] = useState(initial?.topicId ?? "");
  const [scheduledDate, setScheduledDate] = useState(
    initial?.scheduledDate ?? defaultDate,
  );
  const [scheduledTime, setScheduledTime] = useState(
    initial?.scheduledTime ?? "",
  );
  const [scheduledEndTime, setScheduledEndTime] = useState(
    initial?.scheduledEndTime ?? "",
  );
  const [sections, setSections] = useState<SectionsDraft>(() =>
    createInitialSections(initial),
  );

  function updateSection(
    type: StudySectionType,
    patch: Partial<SectionDraft>,
  ) {
    setSections((current) => ({
      ...current,
      [type]: { ...current[type], ...patch },
    }));
  }

  const sectionsJson = JSON.stringify(sections);
  const fieldErrors = state.fieldErrors;
  const cancelHref =
    mode === "edit" && initial?.sessionId
      ? `/estudio/sesion/${initial.sessionId}`
      : "/estudio";

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-4"
    >
      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-alert-border bg-alert px-4 py-3 text-label text-alert-fg"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{state.message}</p>
        </div>
      ) : null}

      {mode === "edit" && initial?.sessionId ? (
        <input type="hidden" name="sessionId" value={initial.sessionId} />
      ) : null}
      <input type="hidden" name="planWeekId" value={planWeekId} />
      <input type="hidden" name="sectionsJson" value={sectionsJson} />

      <section className="flex flex-col gap-4 rounded-xl bg-card-neutral p-5">
        <header className="flex flex-col gap-1">
          <h2 className="text-heading-sm text-balance text-on-surface">
            Datos de la sesión
          </h2>
          <p className="text-label text-pretty text-on-surface-variant">
            {monthLabel} · {weekLabel} · {getStudyCategoryLabel(category)}
          </p>
        </header>

        <div className="flex flex-col gap-2">
          <label htmlFor="session-topic" className={studyLabelClassName}>
            Tema de la categoría
          </label>
          <select
            id="session-topic"
            name="topicId"
            value={topicId}
            onChange={(event) => setTopicId(event.target.value)}
            aria-invalid={fieldErrors.topicId ? true : undefined}
            aria-describedby={
              fieldErrors.topicId ? "session-topic-error" : undefined
            }
            className={studySelectClassName}
          >
            <option value="">Elige un tema disponible</option>
            {candidates.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.title}
                {topic.reference ? ` · ${topic.reference}` : ""}
              </option>
            ))}
          </select>
          {fieldErrors.topicId ? (
            <p id="session-topic-error" role="alert" className={studyFieldErrorClassName}>
              {fieldErrors.topicId}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="session-date" className={studyLabelClassName}>
            Fecha
          </label>
          <input
            id="session-date"
            name="scheduledDate"
            type="date"
            min={minDate}
            max={maxDate}
            value={scheduledDate}
            onChange={(event) => setScheduledDate(event.target.value)}
            aria-invalid={fieldErrors.scheduledDate ? true : undefined}
            aria-describedby={
              fieldErrors.scheduledDate ? "session-date-error" : undefined
            }
            className={`${studyInputClassName} tabular-nums`}
          />
          {fieldErrors.scheduledDate ? (
            <p
              id="session-date-error"
              role="alert"
              className={studyFieldErrorClassName}
            >
              {fieldErrors.scheduledDate}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <label
              htmlFor="session-time"
              className={`${studyLabelClassName} min-h-10`}
            >
              Hora de inicio (opcional)
            </label>
            <input
              id="session-time"
              name="scheduledTime"
              type="time"
              value={scheduledTime}
              onChange={(event) => {
                const next = event.target.value;
                setScheduledTime(next);
                if (!next) {
                  setScheduledEndTime("");
                }
              }}
              aria-invalid={fieldErrors.scheduledTime ? true : undefined}
              aria-describedby={
                fieldErrors.scheduledTime ? "session-time-error" : undefined
              }
              className={`${studyInputClassName} tabular-nums`}
            />
            {fieldErrors.scheduledTime ? (
              <p
                id="session-time-error"
                role="alert"
                className={studyFieldErrorClassName}
              >
                {fieldErrors.scheduledTime}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <label
              htmlFor="session-end-time"
              className={`${studyLabelClassName} min-h-10`}
            >
              Hora de fin (opcional)
            </label>
            <input
              id="session-end-time"
              name="scheduledEndTime"
              type="time"
              min={scheduledTime || undefined}
              value={scheduledEndTime}
              onChange={(event) => setScheduledEndTime(event.target.value)}
              disabled={!scheduledTime}
              aria-invalid={fieldErrors.scheduledEndTime ? true : undefined}
              aria-describedby={
                fieldErrors.scheduledEndTime
                  ? "session-end-time-error"
                  : undefined
              }
              className={`${studyInputClassName} tabular-nums disabled:opacity-60`}
            />
            {fieldErrors.scheduledEndTime ? (
              <p
                id="session-end-time-error"
                role="alert"
                className={studyFieldErrorClassName}
              >
                {fieldErrors.scheduledEndTime}
              </p>
            ) : null}
          </div>
        </div>

        <p className="text-label text-pretty text-on-surface-variant">
          Al guardar, esta sesión aparecerá automáticamente en el Horario
          semanal de toda la familia.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <header className="flex flex-col gap-1">
          <h2 className="text-heading-sm text-balance text-on-surface">
            Secciones del programa
          </h2>
          <p className="text-label text-pretty text-on-surface-variant">
            Completa al menos una sección con texto o enlaces. Las secciones
            vacías no se guardan ni se muestran al leer el programa.
          </p>
        </header>

        {fieldErrors.sections || fieldErrors.general ? (
          <p role="alert" className={studyFieldErrorClassName}>
            {fieldErrors.sections ?? fieldErrors.general}
          </p>
        ) : null}

        {STUDY_SECTIONS.map((definition) => {
          const draft = sections[definition.type];
          const sectionTitle = `${definition.position}. ${definition.label}`;
          const bodyId = `session-${definition.type}-body`;
          const responsibleId = `session-${definition.type}-responsible`;
          return (
            <fieldset
              key={definition.type}
              className="flex flex-col gap-3 rounded-xl border border-outline bg-surface p-4"
            >
              <legend className="px-1 text-body-md text-on-surface">
                {sectionTitle}
              </legend>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor={bodyId}
                  className="text-label text-on-surface-variant"
                >
                  Texto o notas (opcional)
                </label>
                <textarea
                  id={bodyId}
                  rows={3}
                  value={draft.body}
                  onChange={(event) =>
                    updateSection(definition.type, { body: event.target.value })
                  }
                  placeholder="Escribe el contenido de esta sección o déjala vacía."
                  maxLength={6000}
                  className={studyTextareaClassName}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor={responsibleId}
                  className="text-label text-on-surface-variant"
                >
                  Responsable (opcional)
                </label>
                <select
                  id={responsibleId}
                  value={draft.responsibleId}
                  onChange={(event) =>
                    updateSection(definition.type, {
                      responsibleId: event.target.value,
                    })
                  }
                  className={studySelectClassName}
                >
                  <option value="">Sin asignar</option>
                  {people.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.displayName}
                    </option>
                  ))}
                </select>
              </div>

              <LinksEditor
                idPrefix={`session-${definition.type}`}
                label="Enlaces (opcional)"
                links={draft.links}
                onChange={(links) =>
                  updateSection(definition.type, { links })
                }
                min={0}
                addLabel="Agregar enlace a esta sección"
                emptyHint="Esta sección no tiene enlaces."
                urlPlaceholder="https://www.jw.org/…"
              />
            </fieldset>
          );
        })}
      </section>

      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={isPending} className="h-12 w-full">
          {isPending ? (
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
          ) : null}
          <span className="text-body-md">
            {isPending
              ? "Guardando sesión…"
              : mode === "edit"
                ? "Guardar cambios de la sesión"
                : "Armar sesión"}
          </span>
        </Button>
        <Link
          href={cancelHref}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
