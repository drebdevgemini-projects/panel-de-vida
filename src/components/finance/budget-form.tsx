"use client";

import { useActionState, useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  Copy,
  LoaderCircle,
  Lock,
  Save,
} from "lucide-react";

import { copyPreviousBudgetAction } from "@/app/actions/finance/copy-previous-budget";
import { saveBudgetAction } from "@/app/actions/finance/save-budget";
import { Button } from "@/components/ui/button";
import { getBudgetAlert } from "@/lib/finance/budget";
import type { BudgetAlertState } from "@/lib/finance/types";
import {
  INITIAL_FINANCE_ACTION_STATE,
  type FinanceActionState,
} from "@/lib/finance/errors";
import { formatCop, parseCopInput } from "@/lib/finance/money";
import type {
  BudgetLineView,
  FinanceBudgetData,
} from "@/lib/finance/types";

import {
  financeFieldErrorClassName,
  financeInputClassName,
  financeLabelClassName,
} from "./form-styles";

function createClientId(): string {
  return crypto.randomUUID();
}

function amountToInput(amount: number): string {
  return amount === 0 ? "0" : String(amount);
}

function buildValuesFromData(data: FinanceBudgetData): Record<string, string> {
  const linesByCategory = new Map(
    data.lines.map((line) => [line.categoryId, line]),
  );
  const budgetsByCategory = new Map(
    data.budgets.map((budget) => [budget.category_id, budget]),
  );
  const values: Record<string, string> = {};
  for (const category of data.expenseCategories) {
    const amount =
      linesByCategory.get(category.id)?.baseAmount ??
      budgetsByCategory.get(category.id)?.base_amount ??
      0;
    values[category.id] = amountToInput(amount);
  }
  return values;
}

function buildSignature(data: FinanceBudgetData): string {
  const values = buildValuesFromData(data);
  return JSON.stringify(
    data.expenseCategories.map((category) => [
      category.id,
      values[category.id] ?? "0",
    ]),
  );
}

function parseInputAmount(raw: string | undefined): number | null {
  if (raw == null) {
    return 0;
  }
  const trimmed = raw.trim();
  if (trimmed === "") {
    return 0;
  }
  return parseCopInput(trimmed);
}

function getAlertClasses(state: BudgetAlertState): string {
  if (state === "excedido" || state === "alerta_100") {
    return "bg-finance-alert-100 text-finance-alert-100-fg";
  }
  if (state === "alerta_80") {
    return "bg-finance-alert-80 text-finance-alert-80-fg";
  }
  return "bg-surface text-on-surface-variant";
}

function ReadOnlyBudgetLine({ line }: { line: BudgetLineView }) {
  return (
    <li className="flex flex-col gap-2.5 rounded-xl bg-card-neutral p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="min-w-0 text-body-md break-words text-on-surface">
          {line.categoryName}
        </span>
        <span
          className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 ${getAlertClasses(
            line.alertState,
          )}`}
        >
          <span className="text-label">{line.alertLabel}</span>
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-col">
          <dt className="text-label text-on-surface-variant">
            Presupuesto base
          </dt>
          <dd className="text-body-md break-words text-on-surface tabular-nums">
            {formatCop(line.baseAmount)}
          </dd>
        </div>
        <div className="flex min-w-0 flex-col">
          <dt className="text-label text-on-surface-variant">Ajuste</dt>
          <dd className="text-body-md break-words text-on-surface tabular-nums">
            {formatCop(line.adjustment)}
          </dd>
        </div>
        <div className="flex min-w-0 flex-col">
          <dt className="text-label text-on-surface-variant">Disponible</dt>
          <dd className="text-body-md break-words text-on-surface tabular-nums">
            {formatCop(line.available)}
          </dd>
        </div>
        <div className="flex min-w-0 flex-col">
          <dt className="text-label text-on-surface-variant">Gastado</dt>
          <dd className="text-body-md break-words text-on-surface tabular-nums">
            {formatCop(line.spent)}
          </dd>
        </div>
        <div className="col-span-2 flex min-w-0 flex-col">
          <dt className="text-label text-on-surface-variant">Restante</dt>
          <dd
            className={`text-body-md break-words tabular-nums ${
              line.remaining < 0
                ? "text-destructive"
                : "text-on-surface"
            }`}
          >
            {line.remaining >= 0
              ? formatCop(line.remaining)
              : `Faltan ${formatCop(-line.remaining)}`}
          </dd>
        </div>
      </dl>
    </li>
  );
}

function CopyPreviousBudgetForm({
  data,
  editable,
}: {
  data: FinanceBudgetData;
  editable: boolean;
}) {
  const [state, formAction, isPending] = useActionState<
    FinanceActionState,
    FormData
  >(
    async (previous, formData) => {
      formData.set("clientMutationId", createClientId());
      return copyPreviousBudgetAction(previous, formData);
    },
    INITIAL_FINANCE_ACTION_STATE,
  );

  if (!editable) {
    return null;
  }

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name="monthStart" value={data.monthStart} />
      <Button
        type="submit"
        variant="outline"
        disabled={isPending || !data.hasPreviousMonth}
        className="h-11 w-full border-primary bg-surface text-on-surface sm:w-auto"
      >
        {isPending ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Copy className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span className="text-label">
          {isPending ? "Copiando…" : "Copiar mes anterior"}
        </span>
      </Button>
      {!data.hasPreviousMonth ? (
        <p className="text-label text-pretty text-on-surface-variant">
          No hay un mes anterior registrado para copiar.
        </p>
      ) : (
        <p className="text-label text-pretty text-on-surface-variant">
          Copia los montos base del mes anterior; las categorías nuevas quedan
          en $ 0.
        </p>
      )}
      {state.status === "success" && state.message ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface px-4 py-3 text-label text-on-surface"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{state.message}</p>
        </div>
      ) : null}
      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{state.message}</p>
        </div>
      ) : null}
    </form>
  );
}

export function BudgetForm({
  data,
  canEdit,
}: {
  data: FinanceBudgetData;
  canEdit: boolean;
}) {
  const editable = canEdit && data.status === "abierto";
  const serverSignature = buildSignature(data);
  const [syncedSignature, setSyncedSignature] = useState(serverSignature);
  const [values, setValues] = useState<Record<string, string>>(() =>
    buildValuesFromData(data),
  );
  const [state, formAction, isPending] = useActionState<
    FinanceActionState,
    FormData
  >(
    async (previous, formData) => {
      formData.set("clientMutationId", createClientId());
      return saveBudgetAction(previous, formData);
    },
    INITIAL_FINANCE_ACTION_STATE,
  );

  if (serverSignature !== syncedSignature) {
    setSyncedSignature(serverSignature);
    setValues(buildValuesFromData(data));
  }

  const linesByCategory = new Map(
    data.lines.map((line) => [line.categoryId, line]),
  );

  const items = data.expenseCategories.map((category) => ({
    categoryId: category.id,
    baseAmount: values[category.id] ?? "0",
  }));

  const parsedByCategory = new Map<string, number | null>();
  let totalBase = 0;
  let totalAdjustment = 0;
  let totalSpent = 0;
  for (const category of data.expenseCategories) {
    const line = linesByCategory.get(category.id);
    const parsed = parseInputAmount(values[category.id]);
    parsedByCategory.set(category.id, parsed);
    if (parsed !== null) {
      totalBase += parsed;
    }
    totalAdjustment += line?.adjustment ?? 0;
    totalSpent += line?.spent ?? 0;
  }
  const totalAvailable = totalBase + totalAdjustment;
  const totalRemaining = totalAvailable - totalSpent;

  const readOnlyLines = data.lines;

  return (
    <div className="flex flex-col gap-5">
      {!editable ? (
        <div className="flex items-start gap-2 rounded-md bg-card-neutral px-4 py-3">
          <Lock
            className="mt-0.5 size-4 shrink-0 text-on-surface-variant"
            aria-hidden="true"
          />
          <p className="text-label text-pretty text-on-surface-variant">
            {data.status === "cerrado"
              ? `Mes cerrado: el presupuesto de ${data.monthLabel} es solo lectura y conserva los nombres congelados del cierre.`
              : "Solo lectura: puedes consultar el presupuesto, pero necesitas nivel Editor o ser administrador para modificarlo."}
          </p>
        </div>
      ) : null}

      {data.status === "cerrado" ? (
        <section
          aria-labelledby="presupuesto-cerrado-titulo"
          className="flex flex-col gap-3"
        >
          <h2
            id="presupuesto-cerrado-titulo"
            className="font-heading text-heading-sm text-on-surface"
          >
            Presupuesto del mes cerrado
          </h2>
          <ul className="flex flex-col gap-3">
            {readOnlyLines.map((line) => (
              <ReadOnlyBudgetLine key={line.categoryId} line={line} />
            ))}
          </ul>
        </section>
      ) : (
        <form
          action={formAction}
          noValidate
          aria-busy={isPending}
          className="flex flex-col gap-4"
        >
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
          {state.status === "success" && state.message ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-md border border-outline bg-surface px-4 py-3 text-label text-on-surface"
            >
              <CircleCheck
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p className="text-pretty">{state.message}</p>
            </div>
          ) : null}

          <input type="hidden" name="monthStart" value={data.monthStart} />
          <input type="hidden" name="items" value={JSON.stringify(items)} />

          <section
            aria-labelledby="presupuesto-categorias-titulo"
            className="flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <h2
                  id="presupuesto-categorias-titulo"
                  className="font-heading text-heading-sm text-on-surface"
                >
                  Presupuesto por categoría
                </h2>
                <p className="text-label text-pretty text-on-surface-variant">
                  Escribe montos enteros en pesos colombianos. El disponible
                  suma el ajuste automático que venga de un cierre anterior.
                </p>
              </div>
            </div>

            {!editable ? (
              <ul className="flex flex-col gap-3">
                {readOnlyLines.map((line) => (
                  <ReadOnlyBudgetLine key={line.categoryId} line={line} />
                ))}
              </ul>
            ) : data.expenseCategories.length === 0 ? (
              <p className="rounded-xl bg-card-neutral p-4 text-body-md text-pretty text-on-surface">
                No hay categorías de gasto activas para presupuestar. Crea una
                en Categorías o revisa el catálogo.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.expenseCategories.map((category, index) => {
                  const line = linesByCategory.get(category.id);
                  const adjustment = line?.adjustment ?? 0;
                  const spent = line?.spent ?? 0;
                  const parsedBase = parsedByCategory.get(category.id) ?? null;
                  const available =
                    parsedBase === null ? null : parsedBase + adjustment;
                  const remaining =
                    available === null ? null : available - spent;
                  const alert =
                    available === null
                      ? null
                      : getBudgetAlert(available, spent);
                  const rawValue = values[category.id] ?? "0";
                  const fieldError =
                    state.fieldErrors[`items.${index}.baseAmount`] ??
                    (state.fieldErrors.items && data.expenseCategories.length === 1
                      ? state.fieldErrors.items
                      : undefined);
                  const inputId = `presupuesto-${category.id}`;
                  const errorId = `${inputId}-error`;

                  return (
                    <li
                      key={category.id}
                      className="flex flex-col gap-3 rounded-xl bg-card-neutral p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <label
                          htmlFor={inputId}
                          className="min-w-0 text-body-md break-words text-on-surface"
                        >
                          {category.name}
                        </label>
                        {alert ? (
                          <span
                            className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 ${getAlertClasses(
                              alert.state,
                            )}`}
                          >
                            <span className="text-label">{alert.label}</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-col gap-2">
                        <label
                          htmlFor={inputId}
                          className={financeLabelClassName}
                        >
                          Presupuesto base (COP)
                        </label>
                        <input
                          id={inputId}
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          value={rawValue}
                          onChange={(event) => {
                            const next =
                              event.target.value.replace(/[^\d.]/g, "");
                            setValues((current) => ({
                              ...current,
                              [category.id]: next,
                            }));
                          }}
                          disabled={!editable || isPending}
                          aria-invalid={fieldError ? true : undefined}
                          aria-describedby={fieldError ? errorId : undefined}
                          className={financeInputClassName}
                        />
                        {fieldError ? (
                          <p
                            id={errorId}
                            role="alert"
                            className={financeFieldErrorClassName}
                          >
                            {fieldError}
                          </p>
                        ) : null}
                      </div>

                      <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                        <div className="flex min-w-0 flex-col">
                          <dt className="text-label text-on-surface-variant">
                            Ajuste del cierre anterior
                          </dt>
                          <dd className="text-body-md break-words text-on-surface tabular-nums">
                            {formatCop(adjustment)}
                          </dd>
                        </div>
                        <div className="flex min-w-0 flex-col">
                          <dt className="text-label text-on-surface-variant">
                            Disponible
                          </dt>
                          <dd className="text-body-md break-words text-on-surface tabular-nums">
                            {available === null
                              ? "Monto no válido"
                              : formatCop(available)}
                          </dd>
                        </div>
                        <div className="flex min-w-0 flex-col">
                          <dt className="text-label text-on-surface-variant">
                            Gastado
                          </dt>
                          <dd className="text-body-md break-words text-on-surface tabular-nums">
                            {formatCop(spent)}
                          </dd>
                        </div>
                        <div className="flex min-w-0 flex-col">
                          <dt className="text-label text-on-surface-variant">
                            Restante
                          </dt>
                          <dd
                            className={`text-body-md break-words tabular-nums ${
                              remaining !== null && remaining < 0
                                ? "text-destructive"
                                : "text-on-surface"
                            }`}
                          >
                            {remaining === null
                              ? "—"
                              : remaining >= 0
                                ? formatCop(remaining)
                                : `Faltan ${formatCop(-remaining)}`}
                          </dd>
                        </div>
                      </dl>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="presupuesto-totales-titulo"
            className="flex flex-col gap-3 rounded-xl border border-outline bg-card p-4"
          >
            <h2
              id="presupuesto-totales-titulo"
              className="text-body-lg text-on-surface"
            >
              Totales del mes
            </h2>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
              <div className="flex min-w-0 flex-col">
                <dt className="text-label text-on-surface-variant">
                  Presupuesto base total
                </dt>
                <dd className="text-body-md break-words text-on-surface tabular-nums">
                  {formatCop(totalBase)}
                </dd>
              </div>
              <div className="flex min-w-0 flex-col">
                <dt className="text-label text-on-surface-variant">
                  Ajustes del cierre anterior
                </dt>
                <dd className="text-body-md break-words text-on-surface tabular-nums">
                  {formatCop(totalAdjustment)}
                </dd>
              </div>
              <div className="flex min-w-0 flex-col">
                <dt className="text-label text-on-surface-variant">
                  Disponible total
                </dt>
                <dd className="text-body-md break-words text-on-surface tabular-nums">
                  {formatCop(totalAvailable)}
                </dd>
              </div>
              <div className="flex min-w-0 flex-col">
                <dt className="text-label text-on-surface-variant">
                  Gastado total
                </dt>
                <dd className="text-body-md break-words text-on-surface tabular-nums">
                  {formatCop(totalSpent)}
                </dd>
              </div>
              <div className="col-span-2 flex min-w-0 flex-col">
                <dt className="text-label text-on-surface-variant">
                  Saldo restante
                </dt>
                <dd
                  className={`text-body-lg break-words tabular-nums ${
                    totalRemaining < 0
                      ? "text-destructive"
                      : "text-on-surface"
                  }`}
                >
                  {totalRemaining >= 0
                    ? formatCop(totalRemaining)
                    : `Faltan ${formatCop(-totalRemaining)}`}
                </dd>
              </div>
            </dl>

            {editable ? (
              <Button
                type="submit"
                disabled={isPending}
                className="h-12 w-full"
              >
                {isPending ? (
                  <LoaderCircle
                    className="size-5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Save className="size-4 shrink-0" aria-hidden="true" />
                )}
                <span className="text-body-md">
                  {isPending ? "Guardando…" : "Guardar presupuesto"}
                </span>
              </Button>
            ) : null}
          </section>
        </form>
      )}

      <CopyPreviousBudgetForm data={data} editable={editable} />

      <p className="text-label text-pretty text-on-surface-variant">
        Ahorro no aparece en el presupuesto: no es una categoría de gasto ni se
        presupuesta. Los sobrantes se acumulan en Ahorro al cerrar el mes y los
        excesos pasan como ajuste negativo a la misma categoría del mes
        siguiente.
      </p>
    </div>
  );
}
