"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  INITIAL_FINANCE_ACTION_STATE,
  type FinanceActionState,
} from "@/lib/finance/errors";

import {
  financeDialogClassName,
  financeFieldErrorClassName,
  financeInputClassName,
  financeLabelClassName,
} from "./form-styles";
import { useFinanceOffline } from "./finance-offline-provider";

type CategoryFormDialogProps = {
  mode: "create" | "edit";
  categoryId?: string;
  initialName?: string;
};

function createClientId(): string {
  return crypto.randomUUID();
}

export function CategoryFormDialog(props: CategoryFormDialogProps) {
  const [open, setOpen] = useState(false);
  const isCreate = props.mode === "create";

  return (
    <>
      {isCreate ? (
        <Button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-primary bg-primary px-4 text-label text-on-primary"
        >
          <Plus className="size-4 shrink-0" aria-hidden="true" />
          <span className="text-label">Nueva categoría</span>
        </Button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Renombrar categoría ${props.initialName}`}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-outline bg-surface px-3.5 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Pencil className="size-4 shrink-0" aria-hidden="true" />
          <span className="text-label">Renombrar</span>
        </button>
      )}

      {open ? (
        <CategoryFormDialogContent
          mode={props.mode}
          categoryId={props.categoryId}
          initialName={props.initialName ?? ""}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function CategoryFormDialogContent({
  mode,
  categoryId,
  initialName,
  onClose,
}: {
  mode: "create" | "edit";
  categoryId?: string;
  initialName: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { submit } = useFinanceOffline();
  const isCreate = mode === "create";
  const [name, setName] = useState(initialName);
  const [state, formAction, isPending] = useActionState<
    FinanceActionState,
    FormData
  >(
    async (_previous, formData) => {
      const rawName = String(formData.get("name") ?? "");
      if (isCreate) {
        return submit("create_category", {
          id: createClientId(),
          name: rawName,
        });
      }
      return submit("update_category", {
        categoryId: formData.get("categoryId"),
        name: rawName,
      });
    },
    INITIAL_FINANCE_ACTION_STATE,
  );
  const completed =
    state.status === "success" || state.status === "queued";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const fieldId = isCreate
    ? "categoria-nombre-nueva"
    : `categoria-nombre-${categoryId}`;
  const titleId = isCreate ? "categoria-dialogo-nueva" : `categoria-dialogo-${categoryId}`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className={financeDialogClassName}
    >
      {completed ? (
        <div role="status" aria-live="polite" className="flex flex-col gap-4 p-5">
          <div className="flex items-start gap-3">
            <CircleCheck
              className="mt-0.5 size-5 shrink-0 text-on-surface"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-1">
              <h2
                id={titleId}
                className="font-heading text-heading-sm text-balance text-on-surface"
              >
                {isCreate ? "Categoría creada" : "Categoría actualizada"}
              </h2>
              <p className="text-label text-pretty text-on-surface-variant">
                {state.message}
              </p>
            </div>
          </div>
          <Button
            type="button"
            onClick={onClose}
            className="h-11 w-full"
          >
            <span className="text-body-md">Listo</span>
          </Button>
        </div>
      ) : (
        <form
          action={formAction}
          noValidate
          aria-busy={isPending}
          className="flex flex-col gap-4 p-5"
        >
          <header className="flex flex-col gap-1">
            <h2
              id={titleId}
              className="font-heading text-heading-sm text-balance text-on-surface"
            >
              {isCreate ? "Nueva categoría" : "Renombrar categoría"}
            </h2>
            <p className="text-label text-pretty text-on-surface-variant">
              {isCreate
                ? "Se agregará al catálogo de gasto del hogar con base 0 en el mes abierto."
                : "El cambio de nombre se aplica a los movimientos y presupuestos de meses abiertos. Los cierres conservan el nombre congelado."}
            </p>
          </header>

          {state.status === "error" && state.message ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
            >
              <CircleAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p className="text-pretty">{state.message}</p>
            </div>
          ) : null}

          {!isCreate ? (
            <input type="hidden" name="categoryId" value={categoryId} />
          ) : null}

          <div className="flex flex-col gap-2">
            <label htmlFor={fieldId} className={financeLabelClassName}>
              Nombre de la categoría
            </label>
            <input
              id={fieldId}
              name="name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Mercado"
              maxLength={60}
              autoComplete="off"
              aria-invalid={state.fieldErrors.name ? true : undefined}
              aria-describedby={
                state.fieldErrors.name ? `${fieldId}-error` : undefined
              }
              className={financeInputClassName}
            />
            {state.fieldErrors.name ? (
              <p
                id={`${fieldId}-error`}
                role="alert"
                className={financeFieldErrorClassName}
              >
                {state.fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Button type="submit" disabled={isPending} className="h-12 w-full">
              {isPending ? (
                <LoaderCircle
                  className="size-5 animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              <span className="text-body-md">
                {isPending
                  ? "Guardando…"
                  : isCreate
                    ? "Crear categoría"
                    : "Guardar nombre"}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
              className="h-11 w-full border-primary bg-surface text-on-surface"
            >
              <span className="text-label">Cancelar</span>
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}

export function ArchiveCategoryDialog({
  categoryId,
  categoryName,
}: {
  categoryId: string;
  categoryName: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Archivar categoría ${categoryName}`}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-outline bg-surface px-3.5 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Trash2 className="size-4 shrink-0" aria-hidden="true" />
        <span className="text-label">Archivar</span>
      </button>

      {open ? (
        <ArchiveCategoryDialogContent
          categoryId={categoryId}
          categoryName={categoryName}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function ArchiveCategoryDialogContent({
  categoryId,
  categoryName,
  onClose,
}: {
  categoryId: string;
  categoryName: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { submit } = useFinanceOffline();
  const [state, formAction, isPending] = useActionState<
    FinanceActionState,
    FormData
  >(
    async (_previous, formData) =>
      submit("archive_category", {
        categoryId: formData.get("categoryId"),
      }),
    INITIAL_FINANCE_ACTION_STATE,
  );
  const completed =
    state.status === "success" || state.status === "queued";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const titleId = `categoria-archivar-${categoryId}`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className={financeDialogClassName}
    >
      {completed ? (
        <div role="status" aria-live="polite" className="flex flex-col gap-4 p-5">
          <div className="flex items-start gap-3">
            <CircleCheck
              className="mt-0.5 size-5 shrink-0 text-on-surface"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-1">
              <h2
                id={titleId}
                className="font-heading text-heading-sm text-balance text-on-surface"
              >
                Categoría archivada
              </h2>
              <p className="text-label text-pretty text-on-surface-variant">
                {state.message}
              </p>
            </div>
          </div>
          <Button type="button" onClick={onClose} className="h-11 w-full">
            <span className="text-body-md">Listo</span>
          </Button>
        </div>
      ) : (
        <form
          action={formAction}
          noValidate
          aria-busy={isPending}
          className="flex flex-col gap-4 p-5"
        >
          <header className="flex flex-col gap-1">
            <h2
              id={titleId}
              className="font-heading text-heading-sm text-balance text-on-surface"
            >
              Archivar categoría
            </h2>
            <p className="text-label text-pretty text-on-surface-variant">
              ¿Archivar «{categoryName}»? Dejará de ofrecerse en nuevos
              presupuestos y movimientos, pero su historial y cierres se
              conservan.
            </p>
          </header>

          {state.status === "error" && state.message ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
            >
              <CircleAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p className="text-pretty">{state.message}</p>
            </div>
          ) : null}

          <input type="hidden" name="categoryId" value={categoryId} />

          <div className="flex flex-col gap-2">
            <Button
              type="submit"
              disabled={isPending}
              className="h-12 w-full bg-finance-rejected text-finance-rejected-fg hover:opacity-90"
            >
              {isPending ? (
                <LoaderCircle
                  className="size-5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Trash2 className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span className="text-body-md">
                {isPending ? "Archivando…" : "Archivar categoría"}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
              className="h-11 w-full border-primary bg-surface text-on-surface"
            >
              <span className="text-label">Cancelar</span>
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
