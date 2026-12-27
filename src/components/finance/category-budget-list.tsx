import Link from "next/link";
import { BellRing, CircleAlert, Plus } from "lucide-react";

import { formatCop } from "@/lib/finance/money";
import type { BudgetLineView } from "@/lib/finance/types";

function getAlertPriority(line: BudgetLineView): number {
  if (line.alertState === "excedido") {
    return 4;
  }
  if (line.alertState === "alerta_100") {
    return 3;
  }
  if (line.alertState === "alerta_80") {
    return 2;
  }
  return 0;
}

function getLineBadgeClass(line: BudgetLineView): string {
  if (line.alertState === "excedido" || line.alertState === "alerta_100") {
    return "bg-alert-emphasis text-alert-emphasis-fg";
  }
  if (line.alertState === "alerta_80") {
    return "border border-status-border bg-status text-status-fg";
  }
  return "bg-surface text-on-surface-variant";
}

function getBarClass(line: BudgetLineView): string {
  if (line.alertState === "excedido" || line.alertState === "alerta_100") {
    return "bg-finance-alert-100-bar";
  }
  if (line.alertState === "alerta_80") {
    return "bg-finance-alert-80-bar";
  }
  return "bg-finance-alert-normal";
}

function getBarWidth(line: BudgetLineView): number {
  if (line.usagePercent === null) {
    return line.spent > 0 ? 100 : 0;
  }
  return Math.max(0, Math.min(100, line.usagePercent));
}

function BudgetLineCard({ line }: { line: BudgetLineView }) {
  const usedPercent =
    line.usagePercent ?? (line.spent > 0 ? 100 : 0);
  const progressValue = Math.min(100, Math.max(0, usedPercent));
  const isExceeded = line.alertState === "excedido";
  const isCritical = isExceeded || line.alertState === "alerta_100";
  const isAlert = isCritical || line.alertState === "alerta_80";
  const AlertIcon = isCritical ? CircleAlert : BellRing;

  return (
    <article className="flex flex-col gap-2.5 rounded-xl bg-card-neutral p-4">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0 text-body-md break-words text-on-surface">
          {line.categoryName}
        </span>
        <span className="shrink-0 text-label text-on-surface tabular-nums">
          {formatCop(line.spent)} / {formatCop(line.available)}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={`Uso del presupuesto de ${line.categoryName}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressValue}
        className="h-2 w-full overflow-hidden rounded-full bg-finance-budget-track"
      >
        <div
          className={`h-full rounded-full ${getBarClass(line)}`}
          style={{ width: `${getBarWidth(line)}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <span
          className={`inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 py-1 text-label ${
            isAlert || isExceeded
              ? getLineBadgeClass(line)
              : "text-label text-on-surface-variant"
          }`}
        >
          {isAlert ? (
            <AlertIcon className="size-3.5 shrink-0" aria-hidden="true" />
          ) : null}
          <span
            className={`text-label ${
              isCritical ? "font-medium" : ""
            }`}
          >
            {isAlert
              ? `${line.alertLabel} · ${usedPercent} %`
              : `${usedPercent} % usado`}
          </span>
        </span>
        <span className="text-label text-on-surface-variant tabular-nums">
          {line.remaining >= 0
            ? `Quedan ${formatCop(line.remaining)}`
            : `Faltan ${formatCop(-line.remaining)}`}
        </span>
      </div>

      {line.adjustment !== 0 ? (
        <p className="text-label text-on-surface-variant tabular-nums">
          Base {formatCop(line.baseAmount)} · Ajuste {formatCop(line.adjustment)}
        </p>
      ) : null}
    </article>
  );
}

function BudgetAlertBanner({ line }: { line: BudgetLineView }) {
  const isExceeded = line.alertState === "excedido";
  const isCritical = isExceeded || line.alertState === "alerta_100";
  const percent = line.usagePercent ?? (line.spent > 0 ? 100 : 0);
  const title = isExceeded
    ? `Presupuesto excedido · ${line.categoryName}`
    : `Alerta ${line.alertState === "alerta_100" ? "100" : "80"} % · ${line.categoryName}`;
  const detail = isExceeded
    ? `Lleva ${percent} % del presupuesto (${formatCop(line.spent)} de ${formatCop(line.available)}). Supera el disponible por ${formatCop(Math.max(0, line.spent - line.available))}.`
    : `Lleva ${percent} % del presupuesto (${formatCop(line.spent)} de ${formatCop(line.available)}). Quedan ${formatCop(Math.max(0, line.remaining))}.`;
  const BannerIcon = isCritical ? CircleAlert : BellRing;

  return (
    <article
      role={isCritical ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl border p-5 ${
        isCritical
          ? "border-alert-border bg-alert text-alert-fg"
          : "border-status-border bg-status text-status-fg"
      }`}
    >
      <BannerIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-label font-medium">{title}</span>
        <p className="text-body-md text-pretty tabular-nums">{detail}</p>
      </div>
    </article>
  );
}

export function CategoryBudgetList({
  lines,
  monthKey,
}: {
  lines: readonly BudgetLineView[];
  monthKey: string;
}) {
  const alertLine = [...lines].sort(
    (a, b) => getAlertPriority(b) - getAlertPriority(a),
  )[0];
  const featuredAlert =
    alertLine && getAlertPriority(alertLine) > 0 ? alertLine : null;

  return (
    <section
      aria-labelledby="presupuesto-categorias-titulo"
      className="flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="presupuesto-categorias-titulo"
          className="font-heading text-heading-sm text-on-surface"
        >
          Categorías
        </h2>
        {lines.length > 0 ? (
          <span className="text-label text-on-surface-variant tabular-nums">
            {lines.length} {lines.length === 1 ? "categoría" : "categorías"}
          </span>
        ) : null}
      </div>

      {featuredAlert ? <BudgetAlertBanner line={featuredAlert} /> : null}

      {lines.length === 0 ? (
        <div className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5">
          <span className="text-body-md text-pretty text-on-surface">
            Aún no hay presupuesto ni gastos registrados en este mes.
          </span>
          <Link
            href={`/finanzas/presupuesto?mes=${encodeURIComponent(monthKey)}`}
            prefetch={false}
            className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            <span className="text-label">Definir presupuesto</span>
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {lines.map((line) => (
            <BudgetLineCard key={line.categoryId} line={line} />
          ))}
        </div>
      )}
    </section>
  );
}
