"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { FINANCE_ACCOUNT_KIND_LABELS } from "@/lib/finance/catalog";
import {
  INITIAL_FINANCE_ACTION_STATE,
  type FinanceActionState,
} from "@/lib/finance/errors";
import { parseCopInput } from "@/lib/finance/money";
import type { FinanceAccountKind } from "@/lib/finance/types";

import {
  financeDialogClassName,
  financeFieldErrorClassName,
  financeInputClassName,
  financeLabelClassName,
} from "./form-styles";
import { useFinanceOffline } from "./finance-offline-provider";

function createClientId(): string {
  return crypto.randomUUID();
}

type AccountFormDialogProps =
  | { mode: "create" }
  | {
      mode: "edit";
      accountId: string;
      initialName: string;
      initialKind: FinanceAccountKind;
      initialBalance: number;
    };

export function AccountFormDialog(props: AccountFormDialogProps) {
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
          <span className="text-label">Nueva cuenta</span>
        </Button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Editar cuenta ${props.initialName}`}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-outline bg-surface px-3.5 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Pencil className="size-4 shrink-0" aria-hidden="true" />
          <span className="text-label">Editar</span>
        </button>
      )}

      {open ? (
        <AccountFormDialogContent
          props={props}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function AccountFormDialogContent({
  props,
  onClose,
}: {
  props: AccountFormDialogProps;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { submit } = useFinanceOffline();
  const isCreate = props.mode === "create";
  const [name, setName] = useState(isCreate ? "" : props.initialName);
  const [kind, setKind] = useState<FinanceAccountKind>(
    isCreate ? "cuenta" : props.initialKind,
  );
  const [initialBalance, setInitialBalance] = useState(
    isCreate ? "0" : String(props.initialBalance),
  );

  const [state, formAction, isPending] = useActionState<
    FinanceActionState,
    FormData
  >(
    async (_previous, formData) => {
      const payload = {
        name: String(formData.get("name") ?? ""),
        kind: (formData.get("kind") as FinanceAccountKind) ?? "cuenta",
        initialBalance:
          parseCopInput(String(formData.get("initialBalance") ?? "")) ?? -1,
      };
      if (isCreate) {
        return submit("create_account", {
          id: createClientId(),
          ...payload,
        });
      }
      return submit("update_account", {
        accountId: formData.get("accountId"),
        ...payload,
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

  const accountId = isCreate ? "nueva" : props.accountId;
  const titleId = `cuenta-dialogo-${accountId}`;
  const nameId = `cuenta-nombre-${accountId}`;
  const balanceId = `cuenta-saldo-${accountId}`;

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
                {isCreate ? "Cuenta creada" : "Cuenta actualizada"}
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
              {isCreate ? "Nueva cuenta o ahorro" : "Editar cuenta"}
            </h2>
            <p className="text-label text-pretty text-on-surface-variant">
              {isCreate
                ? "Registra una cuenta para movimientos o un ahorro para metas."
                : "El tipo queda fijo después de crear; puedes cambiar el nombre y el saldo inicial."}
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
            <input type="hidden" name="accountId" value={props.accountId} />
          ) : null}

          <div className="flex flex-col gap-2">
            <label htmlFor={nameId} className={financeLabelClassName}>
              Nombre
            </label>
            <input
              id={nameId}
              name="name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Cuenta nómina"
              maxLength={60}
              autoComplete="off"
              aria-invalid={state.fieldErrors.name ? true : undefined}
              aria-describedby={
                state.fieldErrors.name ? `${nameId}-error` : undefined
              }
              className={financeInputClassName}
            />
            {state.fieldErrors.name ? (
              <p
                id={`${nameId}-error`}
                role="alert"
                className={financeFieldErrorClassName}
              >
                {state.fieldErrors.name}
              </p>
            ) : null}
          </div>

          {isCreate ? (
            <div className="flex flex-col gap-2">
              <span className={financeLabelClassName} id={`${balanceId}-tipo`}>
                Tipo
              </span>
              <div
                role="radiogroup"
                aria-labelledby={`${balanceId}-tipo`}
                className="grid grid-cols-2 gap-1 rounded-lg bg-surface p-1"
              >
                {(["cuenta", "ahorro"] as const).map((option) => {
                  const active = kind === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setKind(option)}
                      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        active
                          ? "bg-primary text-on-primary"
                          : "bg-transparent text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      <Wallet className="size-4 shrink-0" aria-hidden="true" />
                      <span className="text-label">
                        {FINANCE_ACCOUNT_KIND_LABELS[option]}
                      </span>
                    </button>
                  );
                })}
              </div>
              {state.fieldErrors.kind ? (
                <p role="alert" className={financeFieldErrorClassName}>
                  {state.fieldErrors.kind}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <span className={financeLabelClassName}>Tipo</span>
              <span className="text-body-md text-on-surface">
                {FINANCE_ACCOUNT_KIND_LABELS[kind]}
              </span>
              <input type="hidden" name="kind" value={kind} />
              <p className="text-label text-pretty text-on-surface-variant">
                El tipo no se puede cambiar después de crear la cuenta.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <label htmlFor={balanceId} className={financeLabelClassName}>
              Saldo inicial (COP)
            </label>
            <input
              id={balanceId}
              name="initialBalance"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={initialBalance}
              onChange={(event) =>
                setInitialBalance(event.target.value.replace(/[^\d.]/g, ""))
              }
              placeholder="0"
              aria-invalid={state.fieldErrors.initialBalance ? true : undefined}
              aria-describedby={
                state.fieldErrors.initialBalance
                  ? `${balanceId}-error`
                  : undefined
              }
              className={financeInputClassName}
            />
            {state.fieldErrors.initialBalance ? (
              <p
                id={`${balanceId}-error`}
                role="alert"
                className={financeFieldErrorClassName}
              >
                {state.fieldErrors.initialBalance}
              </p>
            ) : null}
            <p className="text-label text-pretty text-on-surface-variant">
              Monto entero en pesos, sin decimales. El saldo actual se calcula
              sumando los movimientos activos.
            </p>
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
                    ? "Crear cuenta"
                    : "Guardar cambios"}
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

export function ArchiveAccountDialog({
  accountId,
  accountName,
}: {
  accountId: string;
  accountName: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Archivar cuenta ${accountName}`}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-outline bg-surface px-3.5 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Trash2 className="size-4 shrink-0" aria-hidden="true" />
        <span className="text-label">Archivar</span>
      </button>

      {open ? (
        <ArchiveAccountDialogContent
          accountId={accountId}
          accountName={accountName}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function ArchiveAccountDialogContent({
  accountId,
  accountName,
  onClose,
}: {
  accountId: string;
  accountName: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { submit } = useFinanceOffline();
  const [state, formAction, isPending] = useActionState<
    FinanceActionState,
    FormData
  >(
    async (_previous, formData) =>
      submit("archive_account", {
        accountId: formData.get("accountId"),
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

  const titleId = `archivar-cuenta-${accountId}`;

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
                Cuenta archivada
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
              Archivar cuenta
            </h2>
            <p className="text-label text-pretty text-on-surface-variant">
              ¿Archivar «{accountName}»? Dejará de ofrecerse en nuevos
              movimientos, pero su historial y su saldo se conservan y siguen
              contando para el patrimonio.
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

          <input type="hidden" name="accountId" value={accountId} />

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
                {isPending ? "Archivando…" : "Archivar cuenta"}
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
