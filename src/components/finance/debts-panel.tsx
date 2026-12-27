"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  CalendarClock,
  CircleDollarSign,
  HandCoins,
  Lock,
  NotebookText,
} from "lucide-react";

import {
  buildDebtBalanceViews,
  buildDebtPaymentHistory,
} from "@/lib/finance/balances";
import { formatDateLong } from "@/lib/finance/dates";
import { formatCop } from "@/lib/finance/money";
import { applyPendingOperations } from "@/lib/finance/offline-logic";
import type { FinanceDebtsData } from "@/lib/finance/types";

import { DebtFormDialog } from "./debt-form-dialog";
import { DebtPaymentHistory } from "./debt-payment-history";
import { useFinanceOffline } from "./finance-offline-provider";
import { PendingSyncBadge } from "./pending-badge";

export function DebtsPanel({
  data,
  canEdit,
  openMonthKey,
}: {
  data: FinanceDebtsData;
  canEdit: boolean;
  openMonthKey: string | null;
}) {
  const { operations } = useFinanceOffline();
  const views = useMemo(() => {
    const overlaid = applyPendingOperations(
      {
        openMonthStart: "",
        categories: [],
        budgets: [],
        accounts: data.accountRows,
        debts: data.debtRows,
        movements: data.movementRows,
      },
      operations,
    );
    return buildDebtBalanceViews(overlaid.debts, overlaid.movements)
      .map((view) => ({
        ...view,
        history: buildDebtPaymentHistory(
          view.debt.id,
          overlaid.movements,
          overlaid.accounts,
        ),
      }))
      .sort((a, b) => {
        if (a.isPaidOff !== b.isPaidOff) {
          return a.isPaidOff ? 1 : -1;
        }
        return a.debt.name.localeCompare(b.debt.name, "es-CO", {
          sensitivity: "base",
        });
      });
  }, [data, operations]);

  const totalRemaining = views.reduce(
    (total, view) => total + view.remaining,
    0,
  );
  const activeCount = views.filter((view) => !view.isPaidOff).length;
  const paidOffCount = views.filter((view) => view.isPaidOff).length;

  return (
    <section aria-labelledby="deudas-titulo" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id="deudas-titulo"
            className="font-heading text-heading-sm text-on-surface"
          >
            Deudas
          </h2>
          <p className="text-label text-pretty text-on-surface-variant">
            El saldo pendiente se calcula con el capital de los abonos activos.
            Los intereses no reducen la deuda.
          </p>
        </div>
        {canEdit ? <DebtFormDialog mode="create" /> : null}
      </div>

      <section
        aria-labelledby="deudas-total-titulo"
        className="flex flex-col gap-1 rounded-xl bg-card-neutral p-4"
      >
        <h3
          id="deudas-total-titulo"
          className="text-label text-on-surface-variant"
        >
          Saldo pendiente total
        </h3>
        <span className="font-heading text-heading break-words text-finance-negative-fg tabular-nums">
          {formatCop(totalRemaining)}
        </span>
        <span className="text-label text-pretty text-on-surface-variant">
          {activeCount === 1
            ? "1 deuda activa"
            : `${activeCount} deudas activas`}
          {paidOffCount > 0
            ? ` · ${paidOffCount === 1 ? "1 saldada" : `${paidOffCount} saldadas`}`
            : ""}
          . Las deudas pendientes se restan del patrimonio neto.
        </span>
      </section>

      {!canEdit ? (
        <div className="flex items-start gap-2 rounded-md bg-card-neutral px-4 py-3">
          <Lock
            className="mt-0.5 size-4 shrink-0 text-on-surface-variant"
            aria-hidden="true"
          />
          <p className="text-label text-pretty text-on-surface-variant">
            Solo lectura: puedes consultar deudas y abonos, pero necesitas nivel
            Editor o ser administrador para modificarlas o registrar pagos.
          </p>
        </div>
      ) : null}

      {canEdit && openMonthKey === null ? (
        <div className="flex items-start gap-2 rounded-md bg-card-neutral px-4 py-3">
          <CalendarClock
            className="mt-0.5 size-4 shrink-0 text-on-surface-variant"
            aria-hidden="true"
          />
          <p className="text-label text-pretty text-on-surface-variant">
            No hay un mes abierto para registrar pagos de deuda. Puedes crear y
            editar deudas, pero los abonos requieren un mes abierto.
          </p>
        </div>
      ) : null}

      {views.length === 0 ? (
        <div className="rounded-xl bg-card-neutral p-5">
          <p className="text-body-md text-pretty text-on-surface">
            Aún no hay deudas registradas. Crea una deuda para seguir su saldo
            pendiente y sus abonos.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {views.map((view) => {
            const { debt } = view;
            const progress =
              debt.initial_amount > 0
                ? Math.min(
                    100,
                    Math.max(0, Math.round((view.paid / debt.initial_amount) * 100)),
                  )
                : 0;
            const canPay =
              canEdit && openMonthKey !== null && !view.isPaidOff;

            return (
              <li
                key={debt.id}
                className="flex flex-col gap-3 rounded-xl bg-card-neutral p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-body-md break-words text-on-surface">
                      {debt.name}
                    </span>
                    <span className="text-label text-on-surface-variant">
                      Saldo inicial {formatCop(debt.initial_amount)}
                    </span>
                  </div>
                  {view.isPaidOff ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-finance-status-closed px-2.5 py-1 text-label text-finance-status-closed-fg">
                      <BadgeCheck
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-label">Saldada</span>
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center rounded-full bg-surface px-2.5 py-1 text-label text-on-surface-variant">
                      <span className="text-label">Activa</span>
                    </span>
                  )}
                  {debt.pending ? <PendingSyncBadge /> : null}
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-label text-on-surface-variant">
                    Saldo pendiente
                  </span>
                  <span
                    className={`text-body-lg break-words tabular-nums ${
                      view.isPaidOff
                        ? "text-on-surface-variant"
                        : "text-finance-negative-fg"
                    }`}
                  >
                    {formatCop(view.remaining)}
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label={`Capital abonado de ${debt.name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress}
                  className="h-2 w-full overflow-hidden rounded-full bg-surface-variant"
                >
                  <div
                    className="h-full rounded-full bg-finance-status-open"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="text-label text-on-surface-variant tabular-nums">
                  Abonado a capital {formatCop(view.paid)} ({progress} %)
                </p>

                <dl className="flex flex-col gap-1.5 text-label">
                  {debt.installment_amount !== null ? (
                    <div className="flex items-start gap-1.5">
                      <CircleDollarSign
                        className="mt-0.5 size-3.5 shrink-0 text-on-surface-variant"
                        aria-hidden="true"
                      />
                      <dt className="text-on-surface-variant">Cuota mensual</dt>
                      <dd className="text-on-surface tabular-nums">
                        {formatCop(debt.installment_amount)}
                      </dd>
                    </div>
                  ) : null}
                  {debt.due_date !== null ? (
                    <div className="flex items-start gap-1.5">
                      <CalendarClock
                        className="mt-0.5 size-3.5 shrink-0 text-on-surface-variant"
                        aria-hidden="true"
                      />
                      <dt className="text-on-surface-variant">Vencimiento</dt>
                      <dd className="text-on-surface">
                        {formatDateLong(debt.due_date)}
                      </dd>
                    </div>
                  ) : null}
                  {debt.notes !== null && debt.notes.trim().length > 0 ? (
                    <div className="flex items-start gap-1.5">
                      <NotebookText
                        className="mt-0.5 size-3.5 shrink-0 text-on-surface-variant"
                        aria-hidden="true"
                      />
                      <dt className="sr-only">Notas</dt>
                      <dd className="min-w-0 break-words text-pretty text-on-surface-variant">
                        {debt.notes}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                {canEdit || canPay ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {canPay && openMonthKey ? (
                      <Link
                        href={`/finanzas/movimientos/nuevo?mes=${encodeURIComponent(openMonthKey)}&tipo=pago_deuda&deuda=${encodeURIComponent(debt.id)}`}
                        prefetch={false}
                        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-primary bg-primary px-3.5 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <HandCoins
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-label">Registrar pago</span>
                      </Link>
                    ) : null}
                    {canEdit ? (
                      <DebtFormDialog
                        mode="edit"
                        debtId={debt.id}
                        initialName={debt.name}
                        initialAmount={debt.initial_amount}
                        initialInstallmentAmount={debt.installment_amount}
                        initialDueDate={debt.due_date}
                        initialNotes={debt.notes}
                        paid={view.paid}
                      />
                    ) : null}
                  </div>
                ) : null}

                {view.isPaidOff ? (
                  <p className="text-label text-pretty text-on-surface-variant">
                    Esta deuda está saldada y no admite nuevos pagos. Su
                    historial se conserva abajo.
                  </p>
                ) : null}

                <details className="group rounded-md bg-surface px-3 py-2">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-label text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                    <span className="text-label">
                      Historial de abonos ({view.history.length})
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-on-surface-variant transition-transform group-open:rotate-180"
                    >
                      ▾
                    </span>
                  </summary>
                  <div className="pt-2">
                    <DebtPaymentHistory items={view.history} />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-label text-pretty text-on-surface-variant">
        Un abono se registra como movimiento de tipo Pago de deuda en un mes
        abierto. El total del pago (capital e intereses) consume la categoría
        de gasto que elijas y solo el capital reduce la deuda.
      </p>
    </section>
  );
}
