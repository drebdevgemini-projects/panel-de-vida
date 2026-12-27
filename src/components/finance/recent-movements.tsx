"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowRightLeft,
  HandCoins,
  Plus,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

import {
  FINANCE_MOVEMENT_KIND_LABELS,
  getMovementStatusLabel,
} from "@/lib/finance/catalog";
import { formatDateLong } from "@/lib/finance/dates";
import { formatCop } from "@/lib/finance/money";
import { applyPendingOperations } from "@/lib/finance/offline-logic";
import type {
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceDebtRow,
  FinanceMovementKind,
  FinanceMovementRow,
} from "@/lib/finance/types";

import { useFinanceOffline } from "./finance-offline-provider";

const MAX_RECENT_MOVEMENTS = 5;

function MovementKindIcon({ kind }: { kind: FinanceMovementKind }) {
  switch (kind) {
    case "ingreso":
      return <TrendingUp className="size-4" aria-hidden="true" />;
    case "gasto":
      return <TrendingDown className="size-4" aria-hidden="true" />;
    case "transferencia":
      return <ArrowRightLeft className="size-4" aria-hidden="true" />;
    case "pago_deuda":
      return <HandCoins className="size-4" aria-hidden="true" />;
  }
}

function formatSignedAmount(movement: FinanceMovementRow): string {
  if (movement.kind === "ingreso") {
    return `+${formatCop(movement.amount)}`;
  }
  if (movement.kind === "gasto" || movement.kind === "pago_deuda") {
    return `-${formatCop(movement.amount)}`;
  }
  return formatCop(movement.amount);
}

export function RecentMovements({
  monthStart,
  monthKey,
  isOpen,
  canEdit,
  movements: baseMovements,
  accounts: baseAccounts,
  categories: baseCategories,
  debts: baseDebts,
}: {
  monthStart: string;
  monthKey: string;
  isOpen: boolean;
  canEdit: boolean;
  movements: readonly FinanceMovementRow[];
  accounts: readonly FinanceAccountRow[];
  categories: readonly FinanceCategoryRow[];
  debts: readonly FinanceDebtRow[];
}) {
  const { operations } = useFinanceOffline();

  const { items, totalCount, categoriesById, debtsById } = useMemo(() => {
    const overlaid = isOpen
      ? applyPendingOperations(
          {
            openMonthStart: monthStart,
            categories: baseCategories,
            budgets: [],
            accounts: baseAccounts,
            debts: baseDebts,
            movements: baseMovements,
          },
          operations,
        )
      : {
          categories: baseCategories,
          debts: baseDebts,
          movements: baseMovements,
        };

    const monthMovements = overlaid.movements
      .filter((movement) => movement.month_start === monthStart)
      .sort(
        (a, b) =>
          b.occurred_on.localeCompare(a.occurred_on) ||
          (b.created_at ?? "").localeCompare(a.created_at ?? "") ||
          b.id.localeCompare(a.id),
      );

    return {
      items: monthMovements.slice(0, MAX_RECENT_MOVEMENTS),
      totalCount: monthMovements.length,
      categoriesById: new Map(
        overlaid.categories.map((category) => [category.id, category.name]),
      ),
      debtsById: new Map(overlaid.debts.map((debt) => [debt.id, debt.name])),
    };
  }, [
    isOpen,
    monthStart,
    baseCategories,
    baseAccounts,
    baseDebts,
    baseMovements,
    operations,
  ]);

  return (
    <section
      aria-labelledby="movimientos-recientes-titulo"
      className="flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="movimientos-recientes-titulo"
          className="font-heading text-heading-sm text-on-surface"
        >
          Movimientos recientes
        </h2>
        <Link
          href={`/finanzas/movimientos?mes=${encodeURIComponent(monthKey)}`}
          prefetch={false}
          className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-label text-on-surface-variant transition-colors hover:bg-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="text-label">Ver todos</span>
          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5">
          <p className="text-body-md text-pretty text-on-surface">
            Aún no hay movimientos registrados en este mes.
          </p>
          {canEdit && isOpen ? (
            <Link
              href={`/finanzas/movimientos/nuevo?mes=${encodeURIComponent(monthKey)}`}
              prefetch={false}
              className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              <span className="text-label">Registrar movimiento</span>
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((movement) => {
            const isVoided = movement.voided_at !== null;
            const categoryName = movement.category_id
              ? categoriesById.get(movement.category_id)
              : null;
            const debtName = movement.debt_id
              ? debtsById.get(movement.debt_id)
              : null;
            const detailParts = [
              FINANCE_MOVEMENT_KIND_LABELS[movement.kind],
              formatDateLong(movement.occurred_on),
              ...(debtName ? [debtName] : []),
              ...(categoryName ? [categoryName] : []),
            ];

            const canOpenMovement =
              canEdit && isOpen && !isVoided && !movement.pending;
            const rowClassName = `flex min-h-11 items-center gap-3 rounded-xl p-4 ${
              isVoided
                ? "bg-finance-voided text-finance-voided-fg"
                : "bg-card-neutral"
            } ${
              canOpenMovement
                ? "transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                : ""
            }`;
            const rowContent = (
              <>
                <span
                  aria-hidden="true"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-on-surface"
                >
                  <MovementKindIcon kind={movement.kind} />
                </span>

                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span
                    className={`truncate text-body-md ${
                      isVoided ? "line-through opacity-80" : "text-on-surface"
                    }`}
                  >
                    {movement.description}
                  </span>
                  <span className="truncate text-label text-on-surface-variant">
                    {detailParts.join(" · ")}
                  </span>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <span
                    className={`text-body-md tabular-nums ${
                      isVoided ? "line-through opacity-80" : "text-on-surface"
                    }`}
                  >
                    {formatSignedAmount(movement)}
                  </span>
                  {movement.pending || isVoided ? (
                    <span
                      className={`rounded-full px-2 py-0.5 text-label ${
                        movement.pending
                          ? "bg-finance-pending text-finance-pending-fg"
                          : "bg-surface text-on-surface-variant"
                      }`}
                    >
                      {getMovementStatusLabel(movement)}
                    </span>
                  ) : null}
                </div>
              </>
            );

            return (
              <li key={movement.id}>
                {canOpenMovement ? (
                  <Link
                    href={`/finanzas/movimientos/${movement.id}/editar?mes=${encodeURIComponent(monthKey)}`}
                    prefetch={false}
                    className={rowClassName}
                  >
                    {rowContent}
                  </Link>
                ) : (
                  <div className={rowClassName}>{rowContent}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {totalCount > MAX_RECENT_MOVEMENTS ? (
        <p className="text-label text-on-surface-variant tabular-nums">
          Mostrando los {MAX_RECENT_MOVEMENTS} más recientes de {totalCount}.
        </p>
      ) : null}
    </section>
  );
}
