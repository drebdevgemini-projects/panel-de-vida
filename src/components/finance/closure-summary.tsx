import {
  CircleCheck,
  CircleSlash,
  Lock,
  PiggyBank,
  TriangleAlert,
} from "lucide-react";

import { formatDateLong, formatMonthLabel } from "@/lib/finance/dates";
import { formatCop } from "@/lib/finance/money";
import type { FinanceClosingData } from "@/lib/finance/types";

interface ClosureLineView {
  key: string;
  name: string;
  available: number;
  spent: number;
  surplus: number;
  excess: number;
  nextAdjustment: number;
}

function SummaryRow({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-label text-on-surface-variant">{label}</dt>
      <dd
        className={`shrink-0 text-right break-words tabular-nums ${
          emphasis
            ? "text-body-lg text-on-surface"
            : "text-label text-on-surface"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

function LineBadge({
  surplus,
  excess,
}: {
  surplus: number;
  excess: number;
}) {
  if (excess > 0) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-finance-alert-100 px-2.5 py-1 text-label text-finance-alert-100-fg">
        <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="text-label">Exceso</span>
      </span>
    );
  }
  if (surplus > 0) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-finance-status-open px-2.5 py-1 text-label text-finance-status-open-fg">
        <CircleCheck className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="text-label">Sobrante</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-variant px-2.5 py-1 text-label text-on-surface-variant">
      <CircleSlash className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="text-label">Sin diferencia</span>
    </span>
  );
}

function ClosureLines({
  lines,
  nextMonthLabel,
}: {
  lines: readonly ClosureLineView[];
  nextMonthLabel: string;
}) {
  if (lines.length === 0) {
    return (
      <div className="rounded-xl bg-card-neutral p-5">
        <p className="text-body-md text-pretty text-on-surface">
          No hay categorías con presupuesto ni gastos en este mes.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {lines.map((line) => (
        <li
          key={line.key}
          className="flex flex-col gap-3 rounded-xl bg-card-neutral p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <h4 className="min-w-0 text-body-md break-words text-on-surface">
              {line.name}
            </h4>
            <LineBadge surplus={line.surplus} excess={line.excess} />
          </div>

          <dl className="flex flex-col gap-1.5">
            <SummaryRow label="Presupuesto disponible" value={formatCop(line.available)} />
            <SummaryRow label="Gastado" value={formatCop(line.spent)} />
          </dl>

          <div className="flex flex-col gap-2 border-t border-outline pt-3">
            {line.surplus > 0 ? (
              <div className="flex items-start gap-2 rounded-md bg-surface px-3 py-2">
                <PiggyBank
                  className="mt-0.5 size-4 shrink-0 text-on-surface-variant"
                  aria-hidden="true"
                />
                <p className="text-label text-pretty text-on-surface">
                  Sobrante {formatCop(line.surplus)} que pasa a{" "}
                  <strong className="font-medium">Ahorro</strong> sin contarse
                  como ingreso.
                </p>
              </div>
            ) : null}
            {line.excess > 0 ? (
              <div className="flex items-start gap-2 rounded-md bg-finance-alert-100 px-3 py-2 text-label text-finance-alert-100-fg">
                <TriangleAlert
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p className="text-pretty">
                  Exceso de {formatCop(line.excess)}. Se descontará como ajuste
                  de {formatCop(Math.abs(line.nextAdjustment))} en la misma
                  categoría de {nextMonthLabel}.
                </p>
              </div>
            ) : null}
            {line.surplus === 0 && line.excess === 0 ? (
              <p className="text-label text-pretty text-on-surface-variant">
                Se gastó exactamente lo presupuestado; no genera sobrante ni
                ajuste para el mes siguiente.
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ClosureSummary({ data }: { data: FinanceClosingData }) {
  const nextMonthLabel = formatMonthLabel(data.nextMonthStart);
  const preview = data.preview;
  const closure = data.closure;

  const lines: ClosureLineView[] = data.isClosed
    ? data.closureLines.map((line) => ({
        key: line.category_id,
        name: line.category_name,
        available: line.budget_available,
        spent: line.spent,
        surplus: line.surplus,
        excess: line.excess,
        nextAdjustment: line.next_adjustment,
      }))
    : (preview?.lines ?? []).map((line) => ({
        key: line.categoryId,
        name: line.categoryName,
        available: line.available,
        spent: line.spent,
        surplus: line.surplus,
        excess: line.excess,
        nextAdjustment: line.nextAdjustment,
      }));

  const surplusTotal = closure?.surplus_total ?? preview?.surplusTotal ?? 0;
  const availableTotal =
    closure?.available_total ?? preview?.availableTotal ?? data.summary.availableTotal;

  return (
    <section aria-labelledby="cierre-resumen-titulo" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2
          id="cierre-resumen-titulo"
          className="font-heading text-heading-sm text-on-surface"
        >
          {data.isClosed
            ? `Cierre de ${data.monthLabel}`
            : `Resumen del cierre de ${data.monthLabel}`}
        </h2>
        <p className="text-label text-pretty text-on-surface-variant">
          {data.isClosed
            ? `Cierre registrado el ${formatDateLong(closure?.closed_on ?? data.monthStart)} por ${closure?.closed_by_name ?? "Administrador"}. Los valores y nombres de categorías quedaron congelados.`
            : `Resumen final antes de abrir ${nextMonthLabel}.`}
        </p>
      </div>

      {data.isClosed ? (
        <div className="flex items-start gap-2 rounded-md bg-finance-status-closed px-4 py-3 text-label text-finance-status-closed-fg">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">
            Mes cerrado e inmutable: no admite ediciones, movimientos nuevos ni
            reapertura. Los gastos olvidados se registran como ajuste en el mes
            abierto.
          </p>
        </div>
      ) : null}

      <section
        aria-labelledby="cierre-totales-titulo"
        className="flex flex-col gap-3 rounded-xl bg-card-neutral p-4"
      >
        <h3
          id="cierre-totales-titulo"
          className="text-label text-on-surface-variant"
        >
          Saldo disponible para cerrar
        </h3>
        <span className="font-heading text-heading break-words text-on-surface tabular-nums">
          {formatCop(data.summary.availableBalance)}
        </span>
        <dl className="flex flex-col gap-2 border-t border-outline pt-3">
          <SummaryRow
            label="Ingresos del mes"
            value={formatCop(
              closure?.income_total ?? preview?.incomeTotal ?? data.summary.incomeTotal,
            )}
          />
          <SummaryRow
            label="Gastos del mes"
            value={formatCop(
              closure?.expense_total ?? preview?.expenseTotal ?? data.summary.expenseTotal,
            )}
          />
          <SummaryRow
            label="Presupuesto total disponible"
            value={formatCop(availableTotal)}
          />
          <SummaryRow
            label="Sobrantes que pasan a Ahorro"
            value={formatCop(surplusTotal)}
          />
          <SummaryRow
            label="Ahorro acumulado por cierres"
            value={formatCop(
              closure?.savings_accumulated ?? data.summary.savingsAccumulated,
            )}
          />
          <SummaryRow
            label="Patrimonio neto"
            emphasis
            value={formatCop(closure?.net_worth ?? data.summary.netWorth)}
          />
        </dl>
        <p className="text-label text-pretty text-on-surface-variant">
          Los sobrantes se asignan a Ahorro sin contarse como ingreso nuevo. El
          patrimonio neto es cuentas y ahorros menos deudas pendientes.
        </p>
      </section>

      <section aria-labelledby="cierre-detalle-titulo" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h3
            id="cierre-detalle-titulo"
            className="font-heading text-heading-sm text-on-surface"
          >
            Detalle por categoría de gasto
          </h3>
          <p className="text-label text-pretty text-on-surface-variant">
            {data.isClosed
              ? "Nombres congelados al momento del cierre."
              : `Los excesos se descuentan de la misma categoría en ${nextMonthLabel}; las categorías activas sin exceso abren en 0.`}
          </p>
        </div>
        <ClosureLines lines={lines} nextMonthLabel={nextMonthLabel} />
      </section>
    </section>
  );
}
