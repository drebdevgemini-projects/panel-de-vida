"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CircleAlert,
  CloudOff,
  Wallet,
} from "lucide-react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";
import { formatCop } from "@/lib/finance/money";
import { listPendingFinanceOperations } from "@/lib/finance/offline/offline-store";
import { countPendingOperations } from "@/lib/finance/offline-types";
import type { TodayFinanceSummary } from "@/lib/finance/types";

export function TodayFinanceSummaryCard({
  summary,
  canEdit = false,
  userId,
}: {
  summary: TodayFinanceSummary;
  canEdit?: boolean;
  userId?: string;
}) {
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let active = true;
    const refresh = () => {
      void listPendingFinanceOperations(userId).then((operations) => {
        if (active) {
          setPendingCount(countPendingOperations(operations).pending);
        }
      });
    };

    refresh();
    window.addEventListener("finance-offline-queue-changed", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("finance-offline-queue-changed", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [userId]);

  const visiblePendingCount = userId ? pendingCount : 0;
  const hasBudgetAlerts = summary.budgetAlertCount > 0;
  const hasCriticalAlerts = summary.budgetCriticalCount > 0;
  const hasExtraStatus = hasBudgetAlerts || visiblePendingCount > 0;

  return (
    <section aria-labelledby="hoy-finanzas-titulo">
      <article className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2
              id="hoy-finanzas-titulo"
              className="text-label text-on-surface-variant"
            >
              Finanzas · {summary.monthLabel}
            </h2>
            <span className="font-heading text-heading break-words text-on-surface tabular-nums">
              {formatCop(summary.availableBalance)}
            </span>
            <span className="text-label text-on-surface-variant">
              Saldo disponible del mes
            </span>
          </div>
          <span
            aria-hidden="true"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-on-surface"
          >
            <Wallet className="size-5" />
          </span>
        </div>

        {hasExtraStatus ? (
          <div className="flex flex-wrap items-center gap-2">
            {hasBudgetAlerts ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1",
                  hasCriticalAlerts
                    ? "border-alert-border bg-alert text-alert-fg"
                    : "border-status-border bg-status text-status-fg",
                )}
              >
                {hasCriticalAlerts ? (
                  <CircleAlert
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <BellRing
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="text-label">
                  {summary.budgetAlertCount}{" "}
                  {summary.budgetAlertCount === 1
                    ? "categoría en alerta"
                    : "categorías en alerta"}
                </span>
              </span>
            ) : null}
            {visiblePendingCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-status-border bg-status px-2.5 py-1 text-label text-status-fg">
                <CloudOff className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {visiblePendingCount}{" "}
                  {visiblePendingCount === 1
                    ? "cambio pendiente"
                    : "cambios pendientes"}{" "}
                  de sincronizar
                </span>
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/finanzas"
            prefetch={false}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <span>Abrir Finanzas</span>
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
          {canEdit ? (
            <Link
              href="/finanzas/movimientos/nuevo"
              prefetch={false}
              className={buttonVariants({ variant: "default", size: "sm" })}
            >
              <span>+ Movimiento</span>
            </Link>
          ) : null}
        </div>
      </article>
    </section>
  );
}
