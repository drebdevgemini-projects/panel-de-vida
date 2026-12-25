"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  Pencil,
  Plus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  INITIAL_FINANCE_ACTION_STATE,
  type FinanceActionState,
} from "@/lib/finance/errors";
import { formatCop, parseCopInput } from "@/lib/finance/money";

import {
  financeDialogClassName,
  financeFieldErrorClassName,
  financeInputClassName,
  financeLabelClassName,
  financeTextareaClassName,
} from "./form-styles";
import { useFinanceOffline } from "./finance-offline-provider";

function createClientId(): string {
  return crypto.randomUUID();
}

type DebtFormDialogProps =
  | { mode: "create" }
  | {
      mode: "edit";
      debtId: string;
      initialName: string;
      initialAmount: number;
      initialInstallmentAmount: number | null;
      initialDueDate: string | null;
      initialNotes: string | null;
      paid: number;
    };

export function DebtFormDialog(props: DebtFormDialogProps) {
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
          <span className="text-label">Nueva deuda</span>
        </Button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Editar deuda ${props.initialName}`}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-outline bg-surface px-3.5 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Pencil className="size-4 shrink-0" aria-hidden="true" />
          <span className="text-label">Editar</span>
        </button>
      )}

      {open ? (
        <DebtFormDialogContent props={props} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function DebtFormDialogContent({
  props,
  onClose,
}: {
  props: DebtFormDialogProps;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { submit } = useFinanceOffline();
  const isCreate = props.mode === "create";
  const [name, setName] = useState(isCreate ? "" : props.initialName);
  const [initialAmount, setInitialAmount] = useState(
    isCreate ? "" : String(props.initialAmount),
  );
  const [installmentAmount, setInstallmentAmount] = useState(
    isCreate
      ? ""
      : props.initialInstallmentAmount !== null
        ? String(props.initialInstallmentAmount)
        : "",
  );
  const [dueDate, setDueDate] = useState(
    isCreate ? "" : props.initialDueDate ?? "",
  );
  const [notes, setNotes] = useState(isCreate ? "" : props.initialNotes ?? "");

  const [state, formAction, isPending] = useActionState<
    FinanceActionState,
    FormData
  >(
    async (_previous, formData) => {
      const rawInstallment = String(formData.get("installmentAmount") ?? "").trim();
      const rawDueDate = String(formData.get("dueDate") ?? "").trim();
      const rawNotes = String(formData.get("notes") ?? "").trim();
      const payload = {
        name: String(formData.get("name") ?? ""),
        initialAmount:
          parseCopInput(String(formData.get("initialAmount") ?? "")) ?? -1,
        installmentAmount:
          rawInstallment === ""
            ? null
            : (parseCopInput(rawInstallment) ?? -1),
        dueDate: rawDueDate === "" ? null : rawDueDate,
        notes: rawNotes === "" ? null : rawNotes,
      };
      if (isCreate) {
        return submit("create_debt", { id: createClientId(), ...payload });
      }
      return submit("update_debt", {
        debtId: formData.get("debtId"),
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

  const debtKey = isCreate ? "nueva" : props.debtId;
  const titleId = `deuda-dialogo-${debtKey}`;
  const nameId = `deuda-nombre-${debtKey}`;
  const amountId = `deuda-monto-${debtKey}`;
  const installmentId = `deuda-cuota-${debtKey}`;
  const dueDateId = `deuda-fecha-${debtKey}`;
  const notesId = `deuda-notas-${debtKey}`;
  const fieldErrors = state.fieldErrors;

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
                {isCreate ? "Deuda creada" : "Deuda actualizada"}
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
              {isCreate ? "Nueva deuda" : "Editar deuda"}
            </h2>
            <p className="text-label text-pretty text-on-surface-variant">
              {isCreate
                ? "Registra el saldo inicial; los abonos se descuentan del capital."
                : "Puedes ajustar el saldo inicial, la cuota, la fecha o las notas."}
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
            <input type="hidden" name="debtId" value={props.debtId} />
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
              placeholder="Ej. Credito de libre inversión"
              maxLength={60}
              autoComplete="off"
              aria-invalid={fieldErrors.name ? true : undefined}
              aria-describedby={
                fieldErrors.name ? `${nameId}-error` : undefined
              }
              className={financeInputClassName}
            />
            {fieldErrors.name ? (
              <p
                id={`${nameId}-error`}
                role="alert"
                className={financeFieldErrorClassName}
              >
                {fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor={amountId} className={financeLabelClassName}>
                Saldo inicial (COP)
              </label>
              <input
                id={amountId}
                name="initialAmount"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={initialAmount}
                onChange={(event) =>
                  setInitialAmount(
                    event.target.value.replace(/[^\d.]/g, ""),
                  )
                }
                placeholder="0"
                aria-invalid={fieldErrors.initialAmount ? true : undefined}
                aria-describedby={
                  fieldErrors.initialAmount
                    ? `${amountId}-error`
                    : undefined
                }
                className={financeInputClassName}
              />
              {fieldErrors.initialAmount ? (
                <p
                  id={`${amountId}-error`}
                  role="alert"
                  className={financeFieldErrorClassName}
                >
                  {fieldErrors.initialAmount}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor={installmentId} className={financeLabelClassName}>
                Cuota mensual (opcional)
              </label>
              <input
                id={installmentId}
                name="installmentAmount"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={installmentAmount}
                onChange={(event) =>
                  setInstallmentAmount(
                    event.target.value.replace(/[^\d.]/g, ""),
                  )
                }
                placeholder="0"
                aria-invalid={fieldErrors.installmentAmount ? true : undefined}
                aria-describedby={
                  fieldErrors.installmentAmount
                    ? `${installmentId}-error`
                    : undefined
                }
                className={financeInputClassName}
              />
              {fieldErrors.installmentAmount ? (
                <p
                  id={`${installmentId}-error`}
                  role="alert"
                  className={financeFieldErrorClassName}
                >
                  {fieldErrors.installmentAmount}
                </p>
              ) : null}
            </div>
          </div>

          {!isCreate && props.paid > 0 ? (
            <p className="text-label text-pretty text-on-surface-variant">
              Ya abonaste {formatCop(props.paid)} a capital; el saldo inicial no
              puede quedar por debajo de ese valor.
            </p>
          ) : null}

          <div className="flex flex-col gap-2">
            <label htmlFor={dueDateId} className={financeLabelClassName}>
              Fecha de vencimiento (opcional)
            </label>
            <input
              id={dueDateId}
              name="dueDate"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              aria-invalid={fieldErrors.dueDate ? true : undefined}
              aria-describedby={
                fieldErrors.dueDate ? `${dueDateId}-error` : undefined
              }
              className={financeInputClassName}
            />
            {fieldErrors.dueDate ? (
              <p
                id={`${dueDateId}-error`}
                role="alert"
                className={financeFieldErrorClassName}
              >
                {fieldErrors.dueDate}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={notesId} className={financeLabelClassName}>
              Notas (opcional)
            </label>
            <textarea
              id={notesId}
              name="notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={500}
              placeholder="Detalles del crédito, entidad o condiciones"
              aria-invalid={fieldErrors.notes ? true : undefined}
              aria-describedby={
                fieldErrors.notes ? `${notesId}-error` : undefined
              }
              className={financeTextareaClassName}
            />
            {fieldErrors.notes ? (
              <p
                id={`${notesId}-error`}
                role="alert"
                className={financeFieldErrorClassName}
              >
                {fieldErrors.notes}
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
                    ? "Crear deuda"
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
