"use client";

import { useMemo } from "react";
import { Lock, PiggyBank, TriangleAlert, Wallet } from "lucide-react";

import { buildAccountBalanceViews } from "@/lib/finance/balances";
import { FINANCE_ACCOUNT_KIND_LABELS } from "@/lib/finance/catalog";
import { formatCop } from "@/lib/finance/money";
import { applyPendingOperations } from "@/lib/finance/offline-logic";
import type { FinanceAccountsData } from "@/lib/finance/types";

import {
  AccountFormDialog,
  ArchiveAccountDialog,
} from "./account-form-dialog";
import { useFinanceOffline } from "./finance-offline-provider";
import { PendingSyncBadge } from "./pending-badge";

export function AccountsPanel({
  data,
  canEdit,
}: {
  data: FinanceAccountsData;
  canEdit: boolean;
}) {
  const { operations } = useFinanceOffline();
  const views = useMemo(() => {
    const overlaid = applyPendingOperations(
      {
        openMonthStart: data.openMonthStart ?? "",
        categories: [],
        budgets: [],
        accounts: data.accounts.map((view) => view.account),
        debts: [],
        movements: data.movements,
      },
      operations,
    );
    return buildAccountBalanceViews(overlaid.accounts, overlaid.movements).sort(
      (a, b) => {
        const aArchived = a.account.archived_at !== null ? 1 : 0;
        const bArchived = b.account.archived_at !== null ? 1 : 0;
        if (aArchived !== bArchived) {
          return aArchived - bArchived;
        }
        return a.account.name.localeCompare(b.account.name, "es-CO", {
          sensitivity: "base",
        });
      },
    );
  }, [data, operations]);

  const totalBalance = views.reduce(
    (total, view) => total + view.balance,
    0,
  );
  const negativeCount = views.filter((view) => view.isNegative).length;

  return (
    <section aria-labelledby="cuentas-titulo" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id="cuentas-titulo"
            className="font-heading text-heading-sm text-on-surface"
          >
            Cuentas y ahorros
          </h2>
          <p className="text-label text-pretty text-on-surface-variant">
            Los saldos suman todos los movimientos activos. Las cuentas
            archivadas siguen contando para el patrimonio.
          </p>
        </div>
        {canEdit ? <AccountFormDialog mode="create" /> : null}
      </div>

      <section
        aria-labelledby="cuentas-total-titulo"
        className="flex flex-col gap-1 rounded-xl bg-card-neutral p-4"
      >
        <h3
          id="cuentas-total-titulo"
          className="text-label text-on-surface-variant"
        >
          Total en cuentas y ahorros
        </h3>
        <span
          className={`font-heading text-heading break-words tabular-nums ${
            totalBalance < 0 ? "text-finance-negative-fg" : "text-on-surface"
          }`}
        >
          {formatCop(totalBalance)}
        </span>
        <span className="text-label text-pretty text-on-surface-variant">
          El patrimonio neto resta las deudas pendientes a este total.
        </span>
      </section>

      {negativeCount > 0 ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md bg-finance-negative px-4 py-3 text-label text-finance-negative-fg"
        >
          <TriangleAlert
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <p className="text-pretty">
            {negativeCount === 1
              ? "1 cuenta tiene saldo negativo."
              : `${negativeCount} cuentas tienen saldo negativo.`}
          </p>
        </div>
      ) : null}

      {!canEdit ? (
        <div className="flex items-start gap-2 rounded-md bg-card-neutral px-4 py-3">
          <Lock
            className="mt-0.5 size-4 shrink-0 text-on-surface-variant"
            aria-hidden="true"
          />
          <p className="text-label text-pretty text-on-surface-variant">
            Solo lectura: puedes consultar cuentas y saldos, pero necesitas
            nivel Editor o ser administrador para modificarlos.
          </p>
        </div>
      ) : null}

      {views.length === 0 ? (
        <div className="rounded-xl bg-card-neutral p-5">
          <p className="text-body-md text-pretty text-on-surface">
            Aún no hay cuentas ni ahorros registrados. Crea una cuenta para
            registrar movimientos y calcular tu patrimonio.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {views.map((view) => {
            const { account } = view;
            const archived = account.archived_at !== null;
            return (
              <li
                key={account.id}
                className={`flex flex-col gap-3 rounded-xl p-4 ${
                  archived
                    ? "bg-finance-voided text-finance-voided-fg"
                    : "bg-card-neutral"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-on-surface"
                    >
                      {account.kind === "ahorro" ? (
                        <PiggyBank className="size-4" aria-hidden="true" />
                      ) : (
                        <Wallet className="size-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-body-md break-words text-on-surface">
                        {account.name}
                      </span>
                      <span className="text-label text-on-surface-variant">
                        {FINANCE_ACCOUNT_KIND_LABELS[account.kind]}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 text-body-lg break-words text-on-surface tabular-nums">
                    {formatCop(view.balance)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {view.isNegative ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-finance-negative px-2.5 py-1 text-label text-finance-negative-fg">
                      <TriangleAlert
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-label">Saldo negativo</span>
                    </span>
                  ) : null}
                  {archived ? (
                    <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-1 text-label text-on-surface-variant">
                      <span className="text-label">Archivada</span>
                    </span>
                  ) : null}
                  {account.pending ? <PendingSyncBadge /> : null}
                </div>

                {archived ? (
                  <p className="text-label text-pretty text-on-surface-variant">
                    Archivada: no se ofrece en nuevos movimientos, pero su
                    saldo y su historial cuentan para el patrimonio.
                  </p>
                ) : (
                  <p className="text-label text-pretty text-on-surface-variant tabular-nums">
                    Saldo inicial {formatCop(account.initial_balance)}
                  </p>
                )}

                {canEdit && !archived ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <AccountFormDialog
                      mode="edit"
                      accountId={account.id}
                      initialName={account.name}
                      initialKind={account.kind}
                      initialBalance={account.initial_balance}
                    />
                    <ArchiveAccountDialog
                      accountId={account.id}
                      accountName={account.name}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-label text-pretty text-on-surface-variant">
        Una transferencia a una cuenta de ahorro mueve el saldo sin consumir
        ninguna categoría de gasto.
      </p>
    </section>
  );
}
