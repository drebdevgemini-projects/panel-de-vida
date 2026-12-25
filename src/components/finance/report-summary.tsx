import {
  BadgeCheck,
  CircleAlert,
  Landmark,
  PiggyBank,
  ReceiptText,
  Wallet,
} from "lucide-react";

import { FINANCE_MONTH_STATUS_LABELS } from "@/lib/finance/catalog";
import { formatCop } from "@/lib/finance/money";
import {
  buildFinanceReportText,
  formatFinanceReportFilename,
} from "@/lib/finance/reports";
import type { FinanceReportsData } from "@/lib/finance/types";

import { ReportExportButton } from "./report-export-button";

function Metric({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-label text-on-surface-variant">{label}</dt>
      <dd
        className={`break-words tabular-nums text-on-surface ${
          emphasis ? "text-body-lg" : "text-label"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

export function ReportSummary({ data }: { data: FinanceReportsData }) {
  const { report, summary } = data;
  const exportText = buildFinanceReportText(report);
  const exportFilename = formatFinanceReportFilename(data.monthStart);
  const isOpen = data.status === "abierto";

  return (
    <section aria-labelledby="reporte-mes-titulo" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2
              id="reporte-mes-titulo"
              className="font-heading text-heading-sm text-on-surface"
            >
              Reporte de {data.monthLabel}
            </h2>
            <span
              className={`inline-flex w-fit items-center rounded-full px-2.5 py-1 text-label ${
                isOpen
                  ? "bg-finance-status-open text-finance-status-open-fg"
                  : "bg-finance-status-closed text-finance-status-closed-fg"
              }`}
            >
              <span className="text-label">
                {FINANCE_MONTH_STATUS_LABELS[data.status]}
              </span>
            </span>
          </div>
        </div>
        <p className="text-label text-pretty text-on-surface-variant">
          {isOpen
            ? "Datos en vivo del mes abierto. En meses cerrados se muestran los valores y nombres de categoría congelados al cierre."
            : "Reporte congelado del mes cerrado; los nombres de categoría son los del momento del cierre."}
        </p>
        <ReportExportButton text={exportText} filename={exportFilename} />
      </div>

      <article className="flex flex-col gap-4 rounded-lg border border-outline bg-card p-5 shadow-[var(--overlay-shadow-lg)]">
        <div className="flex flex-col gap-1">
          <span className="text-label text-on-surface-variant">
            Saldo disponible del mes
          </span>
          <span className="font-heading text-display-mobile break-words text-on-surface tabular-nums">
            {formatCop(summary.availableBalance)}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-4 border-t border-outline pt-4">
          <Metric label="Ingresos" value={formatCop(summary.incomeTotal)} />
          <Metric label="Gastos" value={formatCop(summary.expenseTotal)} />
          <Metric
            label="Presupuesto total"
            value={formatCop(summary.availableTotal)}
          />
          <Metric
            label="Ahorro acumulado por cierres"
            value={formatCop(summary.savingsAccumulated)}
          />
        </dl>

        <div className="flex items-center justify-between gap-3 border-t border-outline pt-4">
          <span className="text-label text-on-surface-variant">
            Patrimonio neto (cuentas + ahorros − deudas)
          </span>
          <span
            className={`shrink-0 text-right text-body-lg break-words tabular-nums ${
              summary.netWorth < 0
                ? "text-finance-negative-fg"
                : "text-on-surface"
            }`}
          >
            {formatCop(summary.netWorth)}
          </span>
        </div>
      </article>

      <section aria-labelledby="reporte-categorias-titulo" className="flex flex-col gap-3">
        <h3
          id="reporte-categorias-titulo"
          className="flex items-center gap-2 font-heading text-heading-sm text-on-surface"
        >
          <ReceiptText className="size-5 shrink-0" aria-hidden="true" />
          <span>Detalle por categoría</span>
        </h3>
        {report.categories.length === 0 ? (
          <div className="rounded-xl bg-card-neutral p-4">
            <p className="text-label text-pretty text-on-surface-variant">
              No hay categorías con presupuesto ni gastos en este mes.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {report.categories.map((category) => (
              <li
                key={category.name}
                className="flex flex-col gap-2 rounded-xl bg-card-neutral p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 text-body-md break-words text-on-surface">
                    {category.name}
                  </span>
                  {category.excess !== undefined && category.excess > 0 ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-finance-alert-100 px-2.5 py-1 text-label text-finance-alert-100-fg">
                      <CircleAlert
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-label">Excedido</span>
                    </span>
                  ) : null}
                </div>
                <dl className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-0.5">
                    <dt className="text-label text-on-surface-variant">
                      Disponible
                    </dt>
                    <dd className="text-label break-words text-on-surface tabular-nums">
                      {formatCop(category.available)}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="text-label text-on-surface-variant">
                      Gastado
                    </dt>
                    <dd className="text-label break-words text-on-surface tabular-nums">
                      {formatCop(category.spent)}
                    </dd>
                  </div>
                  {category.surplus !== undefined ? (
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-label text-on-surface-variant">
                        Sobrante a Ahorro
                      </dt>
                      <dd className="text-label break-words text-on-surface tabular-nums">
                        {formatCop(category.surplus)}
                      </dd>
                    </div>
                  ) : null}
                  {category.excess !== undefined ? (
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-label text-on-surface-variant">
                        Exceso
                      </dt>
                      <dd className="text-label break-words text-on-surface tabular-nums">
                        {formatCop(category.excess)}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="reporte-cuentas-titulo" className="flex flex-col gap-3">
        <h3
          id="reporte-cuentas-titulo"
          className="flex items-center gap-2 font-heading text-heading-sm text-on-surface"
        >
          <Wallet className="size-5 shrink-0" aria-hidden="true" />
          <span>Cuentas y ahorros</span>
        </h3>
        {report.accounts.length === 0 ? (
          <div className="rounded-xl bg-card-neutral p-4">
            <p className="text-label text-pretty text-on-surface-variant">
              Sin cuentas registradas.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {report.accounts.map((account, index) => (
              <li
                key={`${account.name}-${index}`}
                className="flex items-center justify-between gap-3 rounded-xl bg-card-neutral p-4"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-on-surface"
                  >
                    {account.kindLabel === "Ahorro" ? (
                      <PiggyBank className="size-4" />
                    ) : (
                      <Wallet className="size-4" />
                    )}
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-body-md break-words text-on-surface">
                      {account.name}
                    </span>
                    <span className="text-label text-on-surface-variant">
                      {account.kindLabel}
                      {account.archived ? " · Archivada" : ""}
                    </span>
                  </div>
                </div>
                <span
                  className={`shrink-0 text-right text-body-md break-words tabular-nums ${
                    account.balance < 0
                      ? "text-finance-negative-fg"
                      : "text-on-surface"
                  }`}
                >
                  {formatCop(account.balance)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="reporte-deudas-titulo" className="flex flex-col gap-3">
        <h3
          id="reporte-deudas-titulo"
          className="flex items-center gap-2 font-heading text-heading-sm text-on-surface"
        >
          <Landmark className="size-5 shrink-0" aria-hidden="true" />
          <span>Deudas</span>
        </h3>
        {report.debts.length === 0 ? (
          <div className="rounded-xl bg-card-neutral p-4">
            <p className="text-label text-pretty text-on-surface-variant">
              Sin deudas registradas.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {report.debts.map((debt, index) => (
              <li
                key={`${debt.name}-${index}`}
                className="flex flex-col gap-1.5 rounded-xl bg-card-neutral p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 text-body-md break-words text-on-surface">
                    {debt.name}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-label ${
                      debt.statusLabel === "Saldada"
                        ? "bg-finance-status-closed text-finance-status-closed-fg"
                        : "bg-surface text-on-surface-variant"
                    }`}
                  >
                    {debt.statusLabel === "Saldada" ? (
                      <BadgeCheck
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="text-label">{debt.statusLabel}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-label text-on-surface-variant">
                    Saldo pendiente
                  </span>
                  <span
                    className={`text-body-md break-words tabular-nums ${
                      debt.remaining > 0
                        ? "text-finance-negative-fg"
                        : "text-on-surface"
                    }`}
                  >
                    {formatCop(debt.remaining)}
                  </span>
                </div>
                <span className="text-label text-on-surface-variant tabular-nums">
                  Saldo inicial {formatCop(debt.initialAmount)}
                  {debt.installmentAmount !== null
                    ? ` · Cuota ${formatCop(debt.installmentAmount)}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
