import Link from "next/link";
import { ArrowRight, History, Lock, LockOpen } from "lucide-react";

import {
  formatDateLong,
  formatMonthLabel,
  getMonthKeyFromStart,
} from "@/lib/finance/dates";
import { formatCop } from "@/lib/finance/money";
import type {
  FinanceMonthClosureRow,
  FinanceMonthSummary,
} from "@/lib/finance/types";

export interface OpenMonthReportCard {
  monthStart: string;
  monthLabel: string;
  summary: FinanceMonthSummary;
}

export function ReportHistory({
  history,
  openMonth,
  selectedMonthStart,
}: {
  history: readonly FinanceMonthClosureRow[];
  openMonth: OpenMonthReportCard | null;
  selectedMonthStart: string;
}) {
  const closed = [...history].sort((a, b) =>
    b.month_start.localeCompare(a.month_start),
  );

  return (
    <section aria-labelledby="reporte-historial-titulo" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2
          id="reporte-historial-titulo"
          className="flex items-center gap-2 font-heading text-heading-sm text-on-surface"
        >
          <History className="size-5 shrink-0" aria-hidden="true" />
          <span>Historial mensual</span>
        </h2>
        <p className="text-label text-pretty text-on-surface-variant">
          Cada mes cerrado conserva su resumen congelado y nunca se reabre.
        </p>
      </div>

      {openMonth ? (
        <Link
          href={`/finanzas/reportes?mes=${encodeURIComponent(getMonthKeyFromStart(openMonth.monthStart))}`}
          prefetch={false}
          aria-current={
            openMonth.monthStart === selectedMonthStart ? "page" : undefined
          }
          className={`flex flex-col gap-3 rounded-xl border p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            openMonth.monthStart === selectedMonthStart
              ? "border-primary bg-card"
              : "border-outline bg-card-neutral hover:bg-surface-variant"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-body-md break-words text-on-surface">
                {openMonth.monthLabel}
              </span>
              <span className="inline-flex w-fit items-center gap-1 rounded-full bg-finance-status-open px-2.5 py-1 text-label text-finance-status-open-fg">
                <LockOpen className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="text-label">Mes abierto</span>
              </span>
            </div>
            <ArrowRight
              className="mt-1 size-4 shrink-0 text-on-surface-variant"
              aria-hidden="true"
            />
          </div>
          <dl className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-0.5">
              <dt className="text-label text-on-surface-variant">Ingresos</dt>
              <dd className="text-label break-words text-on-surface tabular-nums">
                {formatCop(openMonth.summary.incomeTotal)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-label text-on-surface-variant">Gastos</dt>
              <dd className="text-label break-words text-on-surface tabular-nums">
                {formatCop(openMonth.summary.expenseTotal)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-label text-on-surface-variant">
                Saldo disponible
              </dt>
              <dd className="text-label break-words text-on-surface tabular-nums">
                {formatCop(openMonth.summary.availableBalance)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-label text-on-surface-variant">
                Patrimonio neto
              </dt>
              <dd className="text-label break-words text-on-surface tabular-nums">
                {formatCop(openMonth.summary.netWorth)}
              </dd>
            </div>
          </dl>
        </Link>
      ) : null}

      {closed.length === 0 ? (
        <div className="rounded-xl bg-card-neutral p-4">
          <p className="text-label text-pretty text-on-surface-variant">
            Aún no hay meses cerrados en el historial.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {closed.map((closure) => {
            const monthKey = getMonthKeyFromStart(closure.month_start);
            const isSelected = closure.month_start === selectedMonthStart;
            return (
              <li key={closure.month_start}>
                <Link
                  href={`/finanzas/reportes?mes=${encodeURIComponent(monthKey)}`}
                  prefetch={false}
                  aria-current={isSelected ? "page" : undefined}
                  className={`flex flex-col gap-3 rounded-xl border p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    isSelected
                      ? "border-primary bg-card"
                      : "border-outline bg-card-neutral hover:bg-surface-variant"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-body-md break-words text-on-surface">
                        {formatMonthLabel(closure.month_start)}
                      </span>
                      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-finance-status-closed px-2.5 py-1 text-label text-finance-status-closed-fg">
                        <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="text-label">Mes cerrado</span>
                      </span>
                    </div>
                    <ArrowRight
                      className="mt-1 size-4 shrink-0 text-on-surface-variant"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-label text-pretty text-on-surface-variant">
                    Cerrado el {formatDateLong(closure.closed_on)} por{" "}
                    {closure.closed_by_name}.
                  </p>
                  <dl className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-label text-on-surface-variant">
                        Ingresos
                      </dt>
                      <dd className="text-label break-words text-on-surface tabular-nums">
                        {formatCop(closure.income_total)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-label text-on-surface-variant">
                        Gastos
                      </dt>
                      <dd className="text-label break-words text-on-surface tabular-nums">
                        {formatCop(closure.expense_total)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-label text-on-surface-variant">
                        Sobrantes a Ahorro
                      </dt>
                      <dd className="text-label break-words text-on-surface tabular-nums">
                        {formatCop(closure.surplus_total)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-label text-on-surface-variant">
                        Patrimonio neto
                      </dt>
                      <dd className="text-label break-words text-on-surface tabular-nums">
                        {formatCop(closure.net_worth)}
                      </dd>
                    </div>
                  </dl>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
