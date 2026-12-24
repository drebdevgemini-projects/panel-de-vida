"use client";

import { Link2, Plus, Trash2 } from "lucide-react";

import {
  studyFieldErrorClassName,
  studyInputClassName,
  studyLabelClassName,
} from "./form-styles";

export type StudyLinkDraft = {
  label: string;
  url: string;
};

type LinksEditorProps = {
  idPrefix: string;
  label: string;
  links: StudyLinkDraft[];
  onChange: (links: StudyLinkDraft[]) => void;
  error?: string;
  min?: number;
  max?: number;
  addLabel?: string;
  emptyHint?: string;
  urlPlaceholder?: string;
};

export function LinksEditor({
  idPrefix,
  label,
  links,
  onChange,
  error,
  min = 0,
  max = 8,
  addLabel = "Agregar enlace",
  emptyHint,
  urlPlaceholder = "https://www.jw.org/…",
}: LinksEditorProps) {
  function updateLink(
    index: number,
    field: keyof StudyLinkDraft,
    value: string,
  ) {
    onChange(
      links.map((link, current) =>
        current === index ? { ...link, [field]: value } : link,
      ),
    );
  }

  function addLink() {
    if (links.length >= max) {
      return;
    }
    onChange([...links, { label: "", url: "" }]);
  }

  function removeLink(index: number) {
    if (links.length <= min) {
      return;
    }
    onChange(links.filter((_, current) => current !== index));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className={studyLabelClassName}>{label}</span>
        <span className="text-label text-on-surface-variant">
          {links.length}/{max}
        </span>
      </div>

      {links.length === 0 ? (
        <p className="text-label text-pretty text-on-surface-variant">
          {emptyHint ?? "Sin enlaces por ahora."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {links.map((link, index) => (
            <li
              key={`${idPrefix}-link-${index}`}
              className="flex flex-col gap-2 rounded-lg border border-outline bg-surface p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-label text-on-surface-variant">
                  <Link2 className="size-4" aria-hidden="true" />
                  Enlace {index + 1}
                </span>
                {links.length > min ? (
                  <button
                    type="button"
                    onClick={() => removeLink(index)}
                    aria-label={`Quitar enlace ${index + 1}`}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <input
                type="text"
                value={link.label}
                onChange={(event) =>
                  updateLink(index, "label", event.target.value)
                }
                aria-label={`Etiqueta del enlace ${index + 1}`}
                placeholder="Etiqueta (opcional, ej. Video)"
                maxLength={80}
                className={studyInputClassName}
              />
              <input
                type="url"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={link.url}
                onChange={(event) =>
                  updateLink(index, "url", event.target.value)
                }
                aria-label={`URL del enlace ${index + 1} (solo jw.org)`}
                placeholder={urlPlaceholder}
                maxLength={2048}
                className={studyInputClassName}
              />
            </li>
          ))}
        </ul>
      )}

      {links.length < max ? (
        <button
          type="button"
          onClick={addLink}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>{addLabel}</span>
        </button>
      ) : null}

      {error ? (
        <p role="alert" className={studyFieldErrorClassName}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
