/**
 * Saldos de cuentas/ahorros, deudas y patrimonio neto con movimientos activos.
 */

import type {
  AccountBalanceView,
  DebtBalanceView,
  FinanceAccountRow,
  FinanceDebtRow,
  FinanceMovementRow,
} from "./types.ts";

export type BalanceMovement = Pick<
  FinanceMovementRow,
  | "id"
  | "kind"
  | "amount"
  | "account_id"
  | "destination_account_id"
  | "debt_id"
  | "principal_amount"
  | "interest_amount"
  | "voided_at"
>;

export function getAccountBalance(
  account: Pick<FinanceAccountRow, "id" | "initial_balance">,
  movements: readonly BalanceMovement[],
): number {
  let balance = account.initial_balance;
  for (const movement of movements) {
    if (movement.voided_at !== null) {
      continue;
    }
    switch (movement.kind) {
      case "ingreso":
        if (movement.account_id === account.id) {
          balance += movement.amount;
        }
        break;
      case "gasto":
      case "pago_deuda":
        if (movement.account_id === account.id) {
          balance -= movement.amount;
        }
        break;
      case "transferencia":
        if (movement.account_id === account.id) {
          balance -= movement.amount;
        }
        if (movement.destination_account_id === account.id) {
          balance += movement.amount;
        }
        break;
    }
  }
  return balance;
}

export function buildAccountBalanceViews(
  accounts: readonly FinanceAccountRow[],
  movements: readonly BalanceMovement[],
): AccountBalanceView[] {
  return accounts.map((account) => {
    const balance = getAccountBalance(account, movements);
    return { account, balance, isNegative: balance < 0 };
  });
}

export function getDebtPaid(
  debtId: string,
  movements: readonly BalanceMovement[],
  excludeMovementId: string | null = null,
): number {
  return movements.reduce((total, movement) => {
    if (
      movement.kind !== "pago_deuda" ||
      movement.debt_id !== debtId ||
      movement.voided_at !== null ||
      (excludeMovementId !== null && movement.id === excludeMovementId)
    ) {
      return total;
    }
    return total + (movement.principal_amount ?? 0);
  }, 0);
}

export function getDebtRemaining(
  debt: Pick<FinanceDebtRow, "id" | "initial_amount">,
  movements: readonly BalanceMovement[],
): number {
  return Math.max(0, debt.initial_amount - getDebtPaid(debt.id, movements));
}

export function isDebtPaidOff(
  debt: Pick<FinanceDebtRow, "id" | "initial_amount">,
  movements: readonly BalanceMovement[],
): boolean {
  return getDebtPaid(debt.id, movements) >= debt.initial_amount;
}

export function buildDebtBalanceViews(
  debts: readonly FinanceDebtRow[],
  movements: readonly BalanceMovement[],
): DebtBalanceView[] {
  return debts.map((debt) => {
    const paid = getDebtPaid(debt.id, movements);
    const remaining = Math.max(0, debt.initial_amount - paid);
    return {
      debt,
      paid,
      remaining,
      isPaidOff: remaining === 0,
    };
  });
}

export function getTotalAccountsBalance(
  accounts: readonly FinanceAccountRow[],
  movements: readonly BalanceMovement[],
): number {
  return accounts.reduce(
    (total, account) => total + getAccountBalance(account, movements),
    0,
  );
}

export function getTotalDebtRemaining(
  debts: readonly FinanceDebtRow[],
  movements: readonly BalanceMovement[],
): number {
  return debts.reduce(
    (total, debt) => total + Math.max(0, debt.initial_amount - getDebtPaid(debt.id, movements)),
    0,
  );
}

/**
 * Patrimonio neto real: saldos de todas las cuentas y ahorros (incluidas las
 * archivadas) menos saldos pendientes de deudas. No suma el ahorro acumulado
 * por cierres para evitar doble conteo.
 */
export function getNetWorth(
  accounts: readonly FinanceAccountRow[],
  debts: readonly FinanceDebtRow[],
  movements: readonly BalanceMovement[],
): number {
  return (
    getTotalAccountsBalance(accounts, movements) -
    getTotalDebtRemaining(debts, movements)
  );
}

export function canSetDebtInitialAmount(
  debtId: string,
  newInitialAmount: number,
  movements: readonly BalanceMovement[],
  excludeMovementId: string | null = null,
): boolean {
  return (
    Number.isSafeInteger(newInitialAmount) &&
    newInitialAmount > 0 &&
    newInitialAmount >= getDebtPaid(debtId, movements, excludeMovementId)
  );
}

export type DebtPaymentBalanceCheck =
  | "ok"
  | "finance_debt_paid"
  | "finance_debt_invalid";

export function validateDebtPaymentAgainstBalance(
  debt: Pick<FinanceDebtRow, "id" | "initial_amount">,
  movements: readonly BalanceMovement[],
  principalAmount: number,
  interestAmount: number,
  excludeMovementId: string | null = null,
): DebtPaymentBalanceCheck {
  if (
    !Number.isSafeInteger(principalAmount) ||
    !Number.isSafeInteger(interestAmount) ||
    principalAmount < 0 ||
    interestAmount < 0
  ) {
    return "finance_debt_invalid";
  }
  const paid = getDebtPaid(debt.id, movements, excludeMovementId);
  const remaining = debt.initial_amount - paid;
  if (remaining <= 0) {
    return "finance_debt_paid";
  }
  if (principalAmount > remaining) {
    return "finance_debt_invalid";
  }
  return "ok";
}

export interface DebtPaymentHistoryItem {
  movementId: string;
  occurredOn: string;
  description: string;
  amount: number;
  principalAmount: number;
  interestAmount: number;
  accountId: string;
  accountName: string;
  categoryId: string | null;
  createdByName: string;
  voidedAt: string | null;
  voidedByName: string | null;
}

export function buildDebtPaymentHistory(
  debtId: string,
  movements: readonly FinanceMovementRow[],
  accounts: readonly FinanceAccountRow[],
): DebtPaymentHistoryItem[] {
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  return movements
    .filter(
      (movement) =>
        movement.kind === "pago_deuda" &&
        movement.debt_id === debtId &&
        movement.principal_amount !== null &&
        movement.interest_amount !== null,
    )
    .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.id.localeCompare(a.id))
    .map((movement) => ({
      movementId: movement.id,
      occurredOn: movement.occurred_on,
      description: movement.description,
      amount: movement.amount,
      principalAmount: movement.principal_amount ?? 0,
      interestAmount: movement.interest_amount ?? 0,
      accountId: movement.account_id,
      accountName: accountNames.get(movement.account_id) ?? "Cuenta eliminada",
      categoryId: movement.category_id,
      createdByName: movement.created_by_name,
      voidedAt: movement.voided_at,
      voidedByName: movement.voided_by_name,
    }));
}
