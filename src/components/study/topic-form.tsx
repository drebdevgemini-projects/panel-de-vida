"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";

import { createTopicAction } from "@/app/actions/study/create-topic";
import { updateTopicAction } from "@/app/actions/study/update-topic";
import { Button } from "@/components/ui/button";
import { useCreateFormResetKey } from "@/lib/app/use-reset-on-revisit";
import {
  STUDY_CATEGORIES,
  STUDY_CATEGORY_LABELS,
  type StudyCategory,
} from "@/lib/study/catalog";
import {
  INITIAL_TOPIC_FORM_STATE,
  type TopicFormState,
} from "@/lib/study/state";

import {
  studyFieldErrorClassName,
  studyInputClassName,
  studyLabelClassName,
  studySelectClassName,
  studyTextareaClassName,
} from "./form-styles";
import { LinksEditor, type StudyLinkDraft } from "./links-editor";

type TopicFormProps = {
  mode: "create" | "edit";
  topicId?: string;
  initial?: {
    title: string;
    category: StudyCategory;
    reference: string | null;
    notes: string | null;
    links: StudyLinkDraft[];
  };
  defaultCategory?: StudyCategory;
  cancelHref?: string;
  lockCategory?: boolean;
};

export function TopicForm(props: TopicFormProps) {
  const { formKey, bumpFormKey } = useCreateFormResetKey(
    props.mode === "create",
  );
  return (
    <TopicFormInner
      key={`${props.mode}:${props.topicId ?? props.defaultCategory ?? "new"}:${formKey}`}
      onReset={bumpFormKey}
      {...props}
    />
  );
}

function TopicFormInner({
  mode,
  topicId,
  initial,
  defaultCategory = "cualidades",
  cancelHref,
  lockCategory = false,
  onReset,
}: TopicFormProps & { onReset: () => void }) {
  const router = useRouter();
  const action = mode === "create" ? createTopicAction : updateTopicAction;
  const [state, formAction, isPending] = useActionState<
    TopicFormState,
    FormData
  >(action, INITIAL_TOPIC_FORM_STATE);

  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState<StudyCategory>(
    initial?.category ?? defaultCategory,
  );
  const [reference, setReference] = useState(initial?.reference ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [links, setLinks] = useState<StudyLinkDraft[]>(() =>
    initial
      ? initial.links.length > 0
        ? initial.links.map((link) => ({ ...link }))
        : [{ label: "", url: "" }]
      : [{ label: "", url: "" }],
  );

  useEffect(() => {
    if (mode === "create" && state.status === "success" && state.topicId) {
      onReset();
      router.push("/estudio?tab=biblioteca&aviso=tema-creado");
    }
  }, [mode, state, router, onReset]);

  const fieldErrors = state.fieldErrors;

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-4 rounded-xl bg-card-neutral p-5"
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

      {state.status === "success" && state.message ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface px-4 py-3 text-label text-on-surface"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{state.message}</p>
        </div>
      ) : null}

      {topicId ? <input type="hidden" name="topicId" value={topicId} /> : null}
      <input type="hidden" name="links" value={JSON.stringify(links)} />

      <div className="flex flex-col gap-2">
        <label htmlFor="topic-title" className={studyLabelClassName}>
          Título del tema
        </label>
        <input
          id="topic-title"
          name="title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Ej. La paciencia en el hogar"
          maxLength={120}
          aria-invalid={fieldErrors.title ? true : undefined}
          aria-describedby={fieldErrors.title ? "topic-title-error" : undefined}
          className={studyInputClassName}
        />
        {fieldErrors.title ? (
          <p id="topic-title-error" role="alert" className={studyFieldErrorClassName}>
            {fieldErrors.title}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="topic-category" className={studyLabelClassName}>
            Categoría
          </label>
          <select
            id="topic-category"
            name="category"
            value={category}
            onChange={(event) =>
              setCategory(event.target.value as StudyCategory)
            }
            disabled={lockCategory}
            aria-invalid={fieldErrors.category ? true : undefined}
            aria-describedby={
              fieldErrors.category
                ? "topic-category-error"
                : lockCategory
                  ? "topic-category-lock"
                  : undefined
            }
            className={studySelectClassName}
          >
            {STUDY_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {STUDY_CATEGORY_LABELS[value]}
              </option>
            ))}
          </select>
          {lockCategory ? (
            <p
              id="topic-category-lock"
              className="text-label text-pretty text-on-surface-variant"
            >
              La categoría queda fija mientras el tema esté programado en una
              sesión.
            </p>
          ) : null}
          {fieldErrors.category ? (
            <p
              id="topic-category-error"
              role="alert"
              className={studyFieldErrorClassName}
            >
              {fieldErrors.category}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="topic-reference" className={studyLabelClassName}>
            Lectura o cita (opcional)
          </label>
          <input
            id="topic-reference"
            name="reference"
            type="text"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="Ej. Santiago 5:7-11"
            maxLength={120}
            aria-invalid={fieldErrors.reference ? true : undefined}
            aria-describedby={
              fieldErrors.reference ? "topic-reference-error" : undefined
            }
            className={studyInputClassName}
          />
          {fieldErrors.reference ? (
            <p
              id="topic-reference-error"
              role="alert"
              className={studyFieldErrorClassName}
            >
              {fieldErrors.reference}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="topic-notes" className={studyLabelClassName}>
          Notas propias (opcional)
        </label>
        <textarea
          id="topic-notes"
          name="notes"
          rows={4}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Puntos a comentar, preguntas o ideas para la familia."
          maxLength={4000}
          aria-invalid={fieldErrors.notes ? true : undefined}
          aria-describedby={fieldErrors.notes ? "topic-notes-error" : undefined}
          className={studyTextareaClassName}
        />
        {fieldErrors.notes ? (
          <p id="topic-notes-error" role="alert" className={studyFieldErrorClassName}>
            {fieldErrors.notes}
          </p>
        ) : null}
      </div>

      <LinksEditor
        idPrefix="topic"
        label="Enlaces oficiales de jw.org"
        links={links}
        onChange={setLinks}
        min={1}
        error={fieldErrors.links}
        emptyHint="Agrega al menos un enlace oficial de jw.org."
        addLabel="Agregar otro enlace"
      />
      <p className="-mt-1 text-label text-pretty text-on-surface-variant">
        Guarda solo enlaces oficiales de jw.org y notas propias; no copies
        textos ni videos oficiales.
      </p>

      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={isPending} className="h-12 w-full">
          {isPending ? (
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
          ) : null}
          <span className="text-body-md">
            {isPending
              ? "Guardando…"
              : mode === "create"
                ? "Guardar en biblioteca"
                : "Guardar cambios"}
          </span>
        </Button>
        {cancelHref ? (
          <Link
            href={cancelHref}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Cancelar
          </Link>
        ) : null}
      </div>
    </form>
  );
}
