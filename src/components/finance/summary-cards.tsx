import { PiggyBank, Wallet } from "lucide-react";

import { formatCop } from "@/lib/finance/money";
import type { FinanceMonthSummary } from "@/lib/finance/types";

export function SummaryCards({
  summary,
}: {
  summary: FinanceMonthSummary;
}) {
  const negative = summary.availableBalance < 0;

  return (
    <section
      aria-labelledby="resumen-financiero-titulo"
      className="flex flex-col gap-3"
    >
      <h2
        id="resumen-financiero-titulo"
        className="text-body-lg text-on-surface"
      >
        Resumen del mes
      </h2>

      <article className="flex flex-col gap-4 rounded-lg border border-outline bg-card p-5 shadow-[var(--overlay-shadow-lg)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-label text-on-surface-variant">
              Saldo disponible del mes
            </span>
            <span className="font-heading text-display-mobile break-words text-on-surface tabular-nums">
              {formatCop(summary.availableBalance)}
            </span>
          </div>
          <span
            aria-hidden="true"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-variant text-on-surface"
          >
            <Wallet className="size-5" />
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-3 border-t border-outline pt-4">
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-label text-on-surface-variant">Ingresos</dt>
            <dd className="text-body-lg break-words text-on-surface tabular-nums">
              {formatCop(summary.incomeTotal)}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-label text-on-surface-variant">
              Gastos del mes
            </dt>
            <dd className="text-body-lg break-words text-on-surface tabular-nums">
              {formatCop(summary.expenseTotal)}
            </dd>
          </div>
        </dl>

        <div className="flex items-center justify-between gap-3 border-t border-outline pt-4">
          <span className="text-label text-on-surface-variant">
            Patrimonio neto
          </span>
          <span className="text-label text-on-surface tabular-nums">
            {formatCop(summary.netWorth)}
          </span>
        </div>

        {negative ? (
          <p className="rounded-md bg-finance-negative px-3 py-2 text-label text-pretty text-finance-negative-fg">
            Los gastos del mes superan el presupuesto disponible.
          </p>
        ) : null}
      </article>

      <div className="grid grid-cols-2 gap-3">
        <article className="flex min-w-0 flex-col gap-1 rounded-xl bg-card-neutral p-4">
          <span className="text-label text-on-surface-variant">
            Presupuesto total
          </span>
          <span className="text-body-lg break-words text-on-surface tabular-nums">
            {formatCop(summary.availableTotal)}
          </span>
        </article>
        <article className="flex min-w-0 flex-col gap-1 rounded-xl bg-card-neutral p-4">
          <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
            <PiggyBank className="size-4 shrink-0" aria-hidden="true" />
            <span className="text-label">Ahorro acumulado</span>
          </span>
          <span className="text-body-lg break-words text-on-surface tabular-nums">
            {formatCop(summary.savingsAccumulated)}
          </span>
        </article>
      </div>

      <p className="text-label text-pretty text-on-surface-variant">
        El ahorro acumulado reúne los sobrantes de meses cerrados y se informa
        aparte del patrimonio para no contarlo dos veces.
      </p>
    </section>
  );
}
