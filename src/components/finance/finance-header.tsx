import Link from "next/link";
import { ArrowLeft, Lock, LockOpen, Plus } from "lucide-react";

import { FINANCE_MONTH_STATUS_LABELS } from "@/lib/finance/catalog";
import { getMonthKeyFromStart } from "@/lib/finance/dates";

export function FinanceHeader({
  monthStart,
  status,
  canEdit,
  title = "Finanzas",
  subtitle = "Presupuesto del hogar · COP",
}: {
  monthStart: string;
  status: "abierto" | "cerrado";
  canEdit: boolean;
  title?: string;
  subtitle?: string;
}) {
  const isOpen = status === "abierto";
  const statusLabel = FINANCE_MONTH_STATUS_LABELS[status];
  const monthKey = getMonthKeyFromStart(monthStart);
  const StatusIcon = isOpen ? LockOpen : Lock;

  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          {title}
        </h1>
        <p className="text-label text-pretty text-on-surface-variant">
          {subtitle}
        </p>
        <span
          className={`mt-0.5 inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-label ${
            isOpen
              ? "bg-finance-status-open text-finance-status-open-fg"
              : "bg-finance-status-closed text-finance-status-closed-fg"
          }`}
        >
          <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="text-label">{statusLabel}</span>
        </span>
      </div>

      {canEdit && isOpen ? (
        <Link
          href={`/finanzas/movimientos/nuevo?mes=${encodeURIComponent(monthKey)}`}
          prefetch={false}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-primary bg-primary px-4 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Plus className="size-4 shrink-0" aria-hidden="true" />
          <span className="text-label">Movimiento</span>
        </Link>
      ) : null}
    </header>
  );
}

export function FinancePageHeader({
  backHref,
  backLabel,
  eyebrow,
  title,
  description,
}: {
  backHref: string;
  backLabel: string;
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <header className="flex flex-col gap-3">
      <Link
        href={backHref}
        prefetch={false}
        className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full px-2 -ml-2 text-label text-on-surface-variant transition-colors hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>
      <div className="flex flex-col gap-1">
        {eyebrow ? (
          <span className="text-label text-on-surface-variant">{eyebrow}</span>
        ) : null}
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          {title}
        </h1>
        {description ? (
          <p className="text-label text-pretty text-on-surface-variant">
            {description}
          </p>
        ) : null}
      </div>
    </header>
  );
}
