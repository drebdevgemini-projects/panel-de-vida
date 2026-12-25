"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  Save,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  buildAccountBalanceViews,
  buildDebtBalanceViews,
} from "@/lib/finance/balances";
import {
  FINANCE_MOVEMENT_KINDS,
  FINANCE_MOVEMENT_KIND_LABELS,
} from "@/lib/finance/catalog";
import {
  formatMonthLabel,
  getMonthEndIso,
  getMonthKeyFromStart,
  isIsoDateInMonth,
} from "@/lib/finance/dates";
import {
  INITIAL_FINANCE_ACTION_STATE,
  type FinanceActionState,
} from "@/lib/finance/errors";
import { formatCop, parseCopInput } from "@/lib/finance/money";
import { applyPendingOperations } from "@/lib/finance/offline-logic";
import type {
  FinanceMovementFormData,
  FinanceMovementKind,
  FinanceMovementRow,
} from "@/lib/finance/types";

import {
  financeFieldErrorClassName,
  financeInputClassName,
  financeLabelClassName,
  financeSelectClassName,
} from "./form-styles";
import { useFinanceOffline } from "./finance-offline-provider";

function createClientId(): string {
  return crypto.randomUUID();
}

function FieldError({
  id,
  message,
}: {
  id: string;
  message?: string;
}) {
  if (!message) {
    return null;
  }
  return (
    <p id={id} role="alert" className={financeFieldErrorClassName}>
      {message}
    </p>
  );
}

export function MovementForm({
  mode,
  data: baseData,
  todayIso,
  initial,
  initialKind,
  initialDebtId,
}: {
  mode: "create" | "edit";
  data: FinanceMovementFormData;
  todayIso: string;
  initial?: FinanceMovementRow | null;
  initialKind?: FinanceMovementKind;
  initialDebtId?: string;
}) {
  const router = useRouter();
  const { operations, submit } = useFinanceOffline();
  const data = useMemo<FinanceMovementFormData>(() => {
    if (!baseData.isOpen) {
      return baseData;
    }
    const overlaid = applyPendingOperations(
      {
        openMonthStart: baseData.monthStart,
        categories: baseData.categories,
        budgets: [],
        accounts: baseData.accountRows,
        debts: baseData.debtRows,
        movements: baseData.movementRows,
      },
      operations,
    );
    const accounts = buildAccountBalanceViews(
      overlaid.accounts,
      overlaid.movements,
    ).sort((a, b) => {
      const aArchived = a.account.archived_at !== null ? 1 : 0;
      const bArchived = b.account.archived_at !== null ? 1 : 0;
      if (aArchived !== bArchived) {
        return aArchived - bArchived;
      }
      return a.account.name.localeCompare(b.account.name, "es-CO", {
        sensitivity: "base",
      });
    });
    const debts = buildDebtBalanceViews(
      overlaid.debts,
      overlaid.movements,
    ).sort((a, b) => {
      if (a.isPaidOff !== b.isPaidOff) {
        return a.isPaidOff ? 1 : -1;
      }
      return a.debt.name.localeCompare(b.debt.name, "es-CO", {
        sensitivity: "base",
      });
    });
    return {
      ...baseData,
      accounts,
      categories: overlaid.categories,
      debts,
    };
  }, [baseData, operations]);
  const monthKey = getMonthKeyFromStart(data.monthStart);
  const backHref = `/finanzas/movimientos?mes=${encodeURIComponent(monthKey)}`;

  const firstActiveAccountId =
    data.accounts.find((view) => view.account.archived_at === null)?.account
      .id ?? "";

  const [kind, setKind] = useState<FinanceMovementKind>(
    initial?.kind ?? initialKind ?? "gasto",
  );
  const [amount, setAmount] = useState(
    initial ? String(initial.amount) : "",
  );
  const [description, setDescription] = useState(initial?.description ?? "");
  const [occurredOn, setOccurredOn] = useState(
    initial?.occurred_on ??
      (isIsoDateInMonth(todayIso, data.monthStart)
        ? todayIso
        : data.monthStart),
  );
  const [accountId, setAccountId] = useState(
    initial?.account_id ?? firstActiveAccountId,
  );
  const [destinationAccountId, setDestinationAccountId] = useState(
    initial?.destination_account_id ?? "",
  );
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? "");
  const [debtId, setDebtId] = useState(
    initial?.debt_id ?? initialDebtId ?? "",
  );
  const [principalAmount, setPrincipalAmount] = useState(
    initial?.principal_amount != null ? String(initial.principal_amount) : "",
  );
  const [interestAmount, setInterestAmount] = useState(
    initial?.interest_amount != null ? String(initial.interest_amount) : "0",
  );
  const [isAdjustment, setIsAdjustment] = useState(
    initial?.is_adjustment ?? false,
  );
  const [sourceMonth, setSourceMonth] = useState(
    initial?.source_month ?? "",
  );

  const [state, formAction, isPending] = useActionState<
    FinanceActionState,
    FormData
  >(
    async (_previous, formData) => {
      const submittedKind = String(
        formData.get("kind") ?? "gasto",
      ) as FinanceMovementKind;
      const submittedIsPago = submittedKind === "pago_deuda";
      const submittedIsGasto = submittedKind === "gasto";
      const parsedAmount = parseCopInput(
        String(formData.get("amount") ?? ""),
      );
      const rawPrincipal = String(
        formData.get("principalAmount") ?? "",
      ).trim();
      const rawInterest = String(formData.get("interestAmount") ?? "").trim();
      const principalAmount = submittedIsPago
        ? rawPrincipal === ""
          ? -1
          : (parseCopInput(rawPrincipal) ?? -1)
        : null;
      const interestAmount = submittedIsPago
        ? rawInterest === ""
          ? 0
          : (parseCopInput(rawInterest) ?? -1)
        : null;
      const rawDestination = String(
        formData.get("destinationAccountId") ?? "",
      );
      const rawCategory = String(formData.get("categoryId") ?? "");
      const rawDebt = String(formData.get("debtId") ?? "");
      const rawSourceMonth = String(formData.get("sourceMonth") ?? "");
      const adjustmentRequested =
        String(formData.get("isAdjustment") ?? "") === "true";
      const payload = {
        monthStart: String(formData.get("monthStart") ?? data.monthStart),
        kind: submittedKind,
        amount: parsedAmount ?? -1,
        occurredOn: String(formData.get("occurredOn") ?? ""),
        description: String(formData.get("description") ?? ""),
        accountId: String(formData.get("accountId") ?? ""),
        destinationAccountId:
          submittedKind === "transferencia" && rawDestination
            ? rawDestination
            : null,
        categoryId:
          (submittedIsGasto ||
            (submittedIsPago &&
              interestAmount !== null &&
              interestAmount > 0)) &&
          rawCategory
            ? rawCategory
            : null,
        debtId: submittedIsPago && rawDebt ? rawDebt : null,
        principalAmount,
        interestAmount,
        isAdjustment: submittedIsGasto && adjustmentRequested,
        sourceMonth:
          submittedIsGasto && adjustmentRequested && rawSourceMonth
            ? rawSourceMonth
            : null,
      };
      if (mode === "create") {
        return submit("create_movement", {
          id: createClientId(),
          ...payload,
        });
      }
      return submit("update_movement", {
        movementId: formData.get("movementId"),
        ...payload,
      });
    },
    INITIAL_FINANCE_ACTION_STATE,
  );
  const completed =
    state.status === "success" || state.status === "queued";

  useEffect(() => {
    if (
      mode === "create" &&
      (state.status === "success" || state.status === "queued") &&
      state.entityId
    ) {
      router.push(backHref);
    }
  }, [mode, state, router, backHref]);

  const fieldErrors = state.fieldErrors;
  const isPagoDeuda = kind === "pago_deuda";

  const keepAccountIds = new Set(
    [initial?.account_id, initial?.destination_account_id].filter(
      (value): value is string => Boolean(value),
    ),
  );
  const selectableAccounts = data.accounts.filter(
    (view) =>
      view.account.archived_at === null ||
      keepAccountIds.has(view.account.id),
  );
  const selectableCategories = data.categories.filter(
    (category) =>
      category.is_expense &&
      category.system_key !== "ahorro" &&
      (category.archived_at === null || category.id === initial?.category_id),
  );
  const selectableDebts = data.debts.filter(
    (view) =>
      !view.isPaidOff || view.debt.id === initial?.debt_id,
  );

  const principalRaw = principalAmount.trim();
  const interestRaw = interestAmount.trim();
  const parsedPrincipal =
    principalRaw === "" ? null : parseCopInput(principalAmount);
  const parsedInterest =
    interestRaw === "" ? 0 : parseCopInput(interestAmount);
  const pagoTotal =
    parsedPrincipal !== null && parsedInterest !== null
      ? parsedPrincipal + parsedInterest
      : null;
  const needsInterestCategory =
    parsedInterest !== null && parsedInterest > 0;

  const canAdjust = data.isOpen && data.closedMonths.length > 0;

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
          className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{state.message}</p>
        </div>
      ) : null}
      {mode === "edit" && completed && state.message ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface px-4 py-3 text-label text-on-surface"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{state.message}</p>
        </div>
      ) : null}

      <input type="hidden" name="monthStart" value={data.monthStart} />
      {initial ? (
        <input type="hidden" name="movementId" value={initial.id} />
      ) : null}

      <div className="flex flex-col gap-2">
        <span className={financeLabelClassName} id="movimiento-tipo-label">
          Tipo de movimiento
        </span>
        <div
          role="radiogroup"
          aria-labelledby="movimiento-tipo-label"
          className="grid grid-cols-2 gap-1 rounded-lg bg-surface-variant p-1"
        >
          {FINANCE_MOVEMENT_KINDS.map((option) => {
            const active = kind === option;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setKind(option)}
                className={`inline-flex min-h-11 items-center justify-center rounded-md px-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active
                    ? "bg-primary text-on-primary"
                    : "bg-transparent text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <span className="text-label">
                  {FINANCE_MOVEMENT_KIND_LABELS[option]}
                </span>
              </button>
            );
          })}
        </div>
        <FieldError id="movimiento-kind-error" message={fieldErrors.kind} />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="movimiento-descripcion" className={financeLabelClassName}>
          Descripción
        </label>
        <input
          id="movimiento-descripcion"
          name="description"
          type="text"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Ej. Mercado de la semana"
          maxLength={120}
          autoComplete="off"
          aria-invalid={fieldErrors.description ? true : undefined}
          aria-describedby={
            fieldErrors.description ? "movimiento-descripcion-error" : undefined
          }
          className={financeInputClassName}
        />
        <FieldError
          id="movimiento-descripcion-error"
          message={fieldErrors.description}
        />
      </div>

      {isPagoDeuda ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label
                htmlFor="movimiento-capital"
                className={financeLabelClassName}
              >
                Abono a capital (COP)
              </label>
              <input
                id="movimiento-capital"
                name="principalAmount"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={principalAmount}
                onChange={(event) =>
                  setPrincipalAmount(
                    event.target.value.replace(/[^\d.]/g, ""),
                  )
                }
                placeholder="0"
                aria-invalid={fieldErrors.principalAmount ? true : undefined}
                aria-describedby={
                  fieldErrors.principalAmount
                    ? "movimiento-capital-error"
                    : undefined
                }
                className={financeInputClassName}
              />
              <FieldError
                id="movimiento-capital-error"
                message={fieldErrors.principalAmount}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label
                htmlFor="movimiento-interes"
                className={financeLabelClassName}
              >
                Intereses (COP)
              </label>
              <input
                id="movimiento-interes"
                name="interestAmount"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={interestAmount}
                onChange={(event) =>
                  setInterestAmount(
                    event.target.value.replace(/[^\d.]/g, ""),
                  )
                }
                placeholder="0"
                aria-invalid={fieldErrors.interestAmount ? true : undefined}
                aria-describedby={
                  fieldErrors.interestAmount
                    ? "movimiento-interes-error"
                    : undefined
                }
                className={financeInputClassName}
              />
              <FieldError
                id="movimiento-interes-error"
                message={fieldErrors.interestAmount}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-md bg-surface px-4 py-3">
            <span className="text-label text-on-surface-variant">
              Monto total del pago
            </span>
            <span className="text-body-lg text-on-surface tabular-nums">
              {pagoTotal === null ? "—" : formatCop(pagoTotal)}
            </span>
          </div>
          <input
            type="hidden"
            name="amount"
            value={pagoTotal === null ? "" : String(pagoTotal)}
          />
          <FieldError id="movimiento-amount-error" message={fieldErrors.amount} />
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <label htmlFor="movimiento-monto" className={financeLabelClassName}>
            Monto (COP)
          </label>
          <input
            id="movimiento-monto"
            name="amount"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={amount}
            onChange={(event) =>
              setAmount(event.target.value.replace(/[^\d.]/g, ""))
            }
            placeholder="0"
            aria-invalid={fieldErrors.amount ? true : undefined}
            aria-describedby={
              fieldErrors.amount ? "movimiento-monto-error" : undefined
            }
            className={financeInputClassName}
          />
          <FieldError
            id="movimiento-monto-error"
            message={fieldErrors.amount}
          />
          <p className="text-label text-on-surface-variant">
            Monto entero en pesos, sin decimales.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="movimiento-cuenta" className={financeLabelClassName}>
            {kind === "transferencia"
              ? "Cuenta de origen"
              : kind === "ingreso"
                ? "Cuenta donde entra"
                : "Cuenta de donde sale"}
          </label>
          <select
            id="movimiento-cuenta"
            name="accountId"
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
            aria-invalid={fieldErrors.accountId ? true : undefined}
            aria-describedby={
              fieldErrors.accountId ? "movimiento-cuenta-error" : undefined
            }
            className={financeSelectClassName}
          >
            <option value="">Elige la cuenta</option>
            {selectableAccounts.map((view) => (
              <option key={view.account.id} value={view.account.id}>
                {view.account.name} · {formatCop(view.balance)}
                {view.account.archived_at ? " (archivada)" : ""}
              </option>
            ))}
          </select>
          <FieldError
            id="movimiento-cuenta-error"
            message={fieldErrors.accountId}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="movimiento-fecha" className={financeLabelClassName}>
            Fecha
          </label>
          <input
            id="movimiento-fecha"
            name="occurredOn"
            type="date"
            value={occurredOn}
            onChange={(event) => setOccurredOn(event.target.value)}
            min={data.monthStart}
            max={getMonthEndIso(data.monthStart)}
            aria-invalid={fieldErrors.occurredOn ? true : undefined}
            aria-describedby={
              fieldErrors.occurredOn ? "movimiento-fecha-error" : undefined
            }
            className={financeInputClassName}
          />
          <FieldError
            id="movimiento-fecha-error"
            message={fieldErrors.occurredOn}
          />
          <p className="text-label text-on-surface-variant">
            Debe estar dentro de {formatMonthLabel(data.monthStart)}.
          </p>
        </div>
      </div>

      {data.accounts.filter((view) => view.account.archived_at === null)
        .length === 0 ? (
        <p className="text-label text-pretty text-on-surface-variant">
          No hay cuentas activas. Crea una cuenta o ahorro para poder registrar
          movimientos.
        </p>
      ) : null}

      {kind === "transferencia" ? (
        <div className="flex flex-col gap-2">
          <label
            htmlFor="movimiento-destino"
            className={financeLabelClassName}
          >
            Cuenta de destino
          </label>
          <select
            id="movimiento-destino"
            name="destinationAccountId"
            value={destinationAccountId}
            onChange={(event) => setDestinationAccountId(event.target.value)}
            aria-invalid={fieldErrors.destinationAccountId ? true : undefined}
            aria-describedby={
              fieldErrors.destinationAccountId
                ? "movimiento-destino-error"
                : undefined
            }
            className={financeSelectClassName}
          >
            <option value="">Elige la cuenta destino</option>
            {selectableAccounts
              .filter((view) => view.account.id !== accountId)
              .map((view) => (
                <option key={view.account.id} value={view.account.id}>
                  {view.account.name} · {formatCop(view.balance)}
                  {view.account.archived_at ? " (archivada)" : ""}
                </option>
              ))}
          </select>
          <FieldError
            id="movimiento-destino-error"
            message={fieldErrors.destinationAccountId}
          />
          <p className="text-label text-pretty text-on-surface-variant">
            Mover dinero a una cuenta de ahorro no consume ninguna categoría de
            gasto.
          </p>
        </div>
      ) : null}

      {kind === "pago_deuda" ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="movimiento-deuda" className={financeLabelClassName}>
            Deuda
          </label>
          <select
            id="movimiento-deuda"
            name="debtId"
            value={debtId}
            onChange={(event) => setDebtId(event.target.value)}
            aria-invalid={fieldErrors.debtId ? true : undefined}
            aria-describedby={
              fieldErrors.debtId ? "movimiento-deuda-error" : undefined
            }
            className={financeSelectClassName}
          >
            <option value="">Elige la deuda</option>
            {selectableDebts.map((view) => (
              <option key={view.debt.id} value={view.debt.id}>
                {view.debt.name} · Saldo {formatCop(view.remaining)}
                {view.isPaidOff ? " (saldada)" : ""}
              </option>
            ))}
          </select>
          <FieldError
            id="movimiento-deuda-error"
            message={fieldErrors.debtId}
          />
          {selectableDebts.length === 0 ? (
            <p className="text-label text-pretty text-on-surface-variant">
              No hay deudas pendientes. Crea una deuda para registrar pagos.
            </p>
          ) : null}
        </div>
      ) : null}

      {kind === "gasto" ? (
        <>
          <div className="flex flex-col gap-2">
            <label
              htmlFor="movimiento-categoria-gasto"
              className={financeLabelClassName}
            >
              Categoría de gasto
            </label>
            <select
              id="movimiento-categoria-gasto"
              name="categoryId"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              aria-invalid={fieldErrors.categoryId ? true : undefined}
              aria-describedby={
                fieldErrors.categoryId
                  ? "movimiento-categoria-gasto-error"
                  : undefined
              }
              className={financeSelectClassName}
            >
              <option value="">Elige la categoría</option>
              {selectableCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.archived_at ? " (archivada)" : ""}
                </option>
              ))}
            </select>
            <FieldError
              id="movimiento-categoria-gasto-error"
              message={fieldErrors.categoryId}
            />
          </div>

          <div className="flex flex-col gap-3 rounded-md bg-surface p-4">
            <label className="flex min-h-11 items-start gap-3">
              <input
                type="checkbox"
                checked={isAdjustment}
                disabled={!canAdjust && !isAdjustment}
                onChange={(event) => setIsAdjustment(event.target.checked)}
                className="mt-1 size-5 shrink-0 accent-[var(--primary)]"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-body-md text-on-surface">
                  Es un ajuste de un mes cerrado
                </span>
                <span className="text-label text-pretty text-on-surface-variant">
                  Registra un gasto de este mes que corresponde a un mes
                  anterior ya cerrado.
                </span>
              </span>
            </label>
            <input
              type="hidden"
              name="isAdjustment"
              value={isAdjustment ? "true" : "false"}
            />
            <FieldError
              id="movimiento-ajuste-error"
              message={fieldErrors.isAdjustment}
            />
            {!canAdjust && !isAdjustment ? (
              <p className="text-label text-pretty text-on-surface-variant">
                No hay meses cerrados anteriores para asociar un ajuste.
              </p>
            ) : null}
            {isAdjustment ? (
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="movimiento-mes-origen"
                  className={financeLabelClassName}
                >
                  Mes cerrado de origen
                </label>
                <select
                  id="movimiento-mes-origen"
                  name="sourceMonth"
                  value={sourceMonth}
                  onChange={(event) => setSourceMonth(event.target.value)}
                  aria-invalid={fieldErrors.sourceMonth ? true : undefined}
                  aria-describedby={
                    fieldErrors.sourceMonth
                      ? "movimiento-mes-origen-error"
                      : undefined
                  }
                  className={financeSelectClassName}
                >
                  <option value="">Elige el mes cerrado</option>
                  {data.closedMonths.map((month) => (
                    <option key={month.monthStart} value={month.monthStart}>
                      {month.label}
                    </option>
                  ))}
                </select>
                <FieldError
                  id="movimiento-mes-origen-error"
                  message={fieldErrors.sourceMonth}
                />
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      {kind === "pago_deuda" && needsInterestCategory ? (
        <div className="flex flex-col gap-2">
          <label
            htmlFor="movimiento-categoria-interes"
            className={financeLabelClassName}
          >
            Categoría de gasto para los intereses
          </label>
          <select
            id="movimiento-categoria-interes"
            name="categoryId"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            aria-invalid={fieldErrors.categoryId ? true : undefined}
            aria-describedby={
              fieldErrors.categoryId
                ? "movimiento-categoria-interes-error"
                : undefined
            }
            className={financeSelectClassName}
          >
            <option value="">Elige la categoría</option>
            {selectableCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.archived_at ? " (archivada)" : ""}
              </option>
            ))}
          </select>
          <FieldError
            id="movimiento-categoria-interes-error"
            message={fieldErrors.categoryId}
          />
          <p className="text-label text-pretty text-on-surface-variant">
            Solo los intereses consumen presupuesto de la categoría; el abono a
            capital reduce la deuda.
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <Button
          type="submit"
          disabled={isPending || data.accounts.length === 0}
          className="h-12 w-full"
        >
          {isPending ? (
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span className="text-body-md">
            {isPending
              ? "Guardando…"
              : mode === "create"
                ? "Registrar movimiento"
                : "Guardar cambios"}
          </span>
        </Button>
        <Link
          href={backHref}
          prefetch={false}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="text-label">Cancelar</span>
        </Link>
      </div>

      <p className="text-label text-pretty text-on-surface-variant">
        El autor del movimiento se fija con tu sesión; no se puede cambiar
        desde el formulario.
      </p>
    </form>
  );
}
