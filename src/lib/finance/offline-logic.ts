/**
 * Lógica pura de la cola offline de Finanzas: orden FIFO y aplicación de
 * operaciones pendientes como vista optimista sobre los datos cacheados.
 */

import { isExpenseCategory } from "./catalog.ts";
import { addMonthsToStart } from "./dates.ts";
import type {
  PendingFinanceOperation,
} from "./offline-types.ts";
import type {
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceDebtRow,
  FinanceMonthBudgetRow,
  FinanceMovementRow,
} from "./types.ts";

export interface FinanceOverlayBase {
  openMonthStart: string;
  categories: readonly FinanceCategoryRow[];
  budgets: readonly FinanceMonthBudgetRow[];
  accounts: readonly FinanceAccountRow[];
  debts: readonly FinanceDebtRow[];
  movements: readonly FinanceMovementRow[];
  /** Presupuesto del mes anterior para simular `copy_previous_budget`. */
  previousBudgets?: readonly FinanceMonthBudgetRow[];
}

export interface FinanceOverlayResult {
  categories: FinanceCategoryRow[];
  budgets: FinanceMonthBudgetRow[];
  accounts: FinanceAccountRow[];
  debts: FinanceDebtRow[];
  movements: FinanceMovementRow[];
}

export function sortPendingForSync(
  pending: readonly PendingFinanceOperation[],
): PendingFinanceOperation[] {
  return pending
    .filter((item) => item.status === "pendiente")
    .sort(
      (a, b) =>
        a.sequence - b.sequence ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.clientMutationId.localeCompare(b.clientMutationId),
    );
}

function pendingFlag(item: PendingFinanceOperation) {
  return { pending: true, pendingMutationId: item.clientMutationId };
}

export function applyPendingToCategories(
  categories: readonly FinanceCategoryRow[],
  pending: readonly PendingFinanceOperation[],
): FinanceCategoryRow[] {
  const result = categories.map((category) => ({ ...category }));
  for (const item of sortPendingForSync(pending)) {
    if (item.operation === "create_category") {
      if (!result.some((category) => category.id === item.payload.id)) {
        result.push({
          id: item.payload.id,
          name: item.payload.name,
          is_expense: true,
          system_key: null,
          archived_at: null,
          ...pendingFlag(item),
        });
      }
    } else if (item.operation === "update_category") {
      const target = result.find(
        (category) => category.id === item.payload.categoryId,
      );
      if (target) {
        target.name = item.payload.name;
        target.pending = true;
        target.pendingMutationId = item.clientMutationId;
      }
    } else if (item.operation === "archive_category") {
      const target = result.find(
        (category) => category.id === item.payload.categoryId,
      );
      if (target) {
        target.archived_at = item.createdAt;
        target.pending = true;
        target.pendingMutationId = item.clientMutationId;
      }
    }
  }
  return result;
}

export function applyPendingToBudgets(
  budgets: readonly FinanceMonthBudgetRow[],
  pending: readonly PendingFinanceOperation[],
  options: {
    openMonthStart?: string;
    categories?: readonly FinanceCategoryRow[];
    previousBudgets?: readonly FinanceMonthBudgetRow[];
  } = {},
): FinanceMonthBudgetRow[] {
  return applyPendingOperations(
    {
      openMonthStart: options.openMonthStart ?? "",
      categories: options.categories ?? [],
      budgets,
      accounts: [],
      debts: [],
      movements: [],
      previousBudgets: options.previousBudgets,
    },
    pending,
  ).budgets;
}

/**
 * Orquestador de la vista optimista: aplica la cola pendiente en orden y
 * devuelve copias nuevas de todos los modelos. Las operaciones `rechazado` se
 * ignoran, por lo que la vista revierte al no aplicarlas.
 */
export function applyPendingOperations(
  base: FinanceOverlayBase,
  pending: readonly PendingFinanceOperation[],
): FinanceOverlayResult {
  const active = sortPendingForSync(pending);
  const categories = base.categories.map((category) => ({ ...category }));
  const budgets = base.budgets.map((budget) => ({ ...budget }));
  const accounts = base.accounts.map((account) => ({ ...account }));
  const debts = base.debts.map((debt) => ({ ...debt }));
  const movements = base.movements.map((movement) => ({ ...movement }));
  const previousBudgets = (base.previousBudgets ?? base.budgets).map(
    (budget) => ({ ...budget }),
  );

  const ensureBudgetRow = (
    monthStart: string,
    categoryId: string,
    item: PendingFinanceOperation,
  ): FinanceMonthBudgetRow => {
    let row = budgets.find(
      (budget) =>
        budget.month_start === monthStart && budget.category_id === categoryId,
    );
    if (!row) {
      row = {
        month_start: monthStart,
        category_id: categoryId,
        base_amount: 0,
        adjustment: 0,
        ...pendingFlag(item),
      };
      budgets.push(row);
    }
    return row;
  };

  for (const item of active) {
    switch (item.operation) {
      case "create_category": {
        if (!categories.some((category) => category.id === item.payload.id)) {
          categories.push({
            id: item.payload.id,
            name: item.payload.name,
            is_expense: true,
            system_key: null,
            archived_at: null,
            ...pendingFlag(item),
          });
          if (base.openMonthStart) {
            ensureBudgetRow(base.openMonthStart, item.payload.id, item);
          }
        }
        break;
      }
      case "update_category": {
        const target = categories.find(
          (category) => category.id === item.payload.categoryId,
        );
        if (target) {
          target.name = item.payload.name;
          target.pending = true;
          target.pendingMutationId = item.clientMutationId;
        }
        break;
      }
      case "archive_category": {
        const target = categories.find(
          (category) => category.id === item.payload.categoryId,
        );
        if (target) {
          target.archived_at = item.createdAt;
          target.pending = true;
          target.pendingMutationId = item.clientMutationId;
        }
        break;
      }
      case "set_budget": {
        for (const budgetItem of item.payload.items) {
          const category = categories.find(
            (candidate) => candidate.id === budgetItem.categoryId,
          );
          if (!category || !isExpenseCategory(category)) {
            continue;
          }
          const row = ensureBudgetRow(
            item.payload.monthStart,
            budgetItem.categoryId,
            item,
          );
          row.base_amount = budgetItem.baseAmount;
          row.pending = true;
          row.pendingMutationId = item.clientMutationId;
        }
        break;
      }
      case "copy_previous_budget": {
        const previousMonth = addMonthsToStart(item.payload.monthStart, -1);
        for (const category of categories) {
          if (!isExpenseCategory(category) || category.archived_at !== null) {
            continue;
          }
          const previousRow = previousBudgets.find(
            (budget) =>
              budget.month_start === previousMonth &&
              budget.category_id === category.id,
          );
          const row = ensureBudgetRow(
            item.payload.monthStart,
            category.id,
            item,
          );
          row.base_amount = previousRow?.base_amount ?? 0;
          row.pending = true;
          row.pendingMutationId = item.clientMutationId;
        }
        break;
      }
      case "create_account": {
        if (!accounts.some((account) => account.id === item.payload.id)) {
          accounts.push({
            id: item.payload.id,
            name: item.payload.name,
            kind: item.payload.kind,
            initial_balance: item.payload.initialBalance,
            archived_at: null,
            ...pendingFlag(item),
          });
        }
        break;
      }
      case "update_account": {
        const target = accounts.find(
          (account) => account.id === item.payload.accountId,
        );
        if (target) {
          target.name = item.payload.name;
          target.initial_balance = item.payload.initialBalance;
          target.pending = true;
          target.pendingMutationId = item.clientMutationId;
        }
        break;
      }
      case "archive_account": {
        const target = accounts.find(
          (account) => account.id === item.payload.accountId,
        );
        if (target) {
          target.archived_at = item.createdAt;
          target.pending = true;
          target.pendingMutationId = item.clientMutationId;
        }
        break;
      }
      case "create_debt": {
        if (!debts.some((debt) => debt.id === item.payload.id)) {
          debts.push({
            id: item.payload.id,
            name: item.payload.name,
            initial_amount: item.payload.initialAmount,
            installment_amount: item.payload.installmentAmount,
            due_date: item.payload.dueDate,
            notes: item.payload.notes,
            ...pendingFlag(item),
          });
        }
        break;
      }
      case "update_debt": {
        const target = debts.find(
          (debt) => debt.id === item.payload.debtId,
        );
        if (target) {
          target.name = item.payload.name;
          target.initial_amount = item.payload.initialAmount;
          target.installment_amount = item.payload.installmentAmount;
          target.due_date = item.payload.dueDate;
          target.notes = item.payload.notes;
          target.pending = true;
          target.pendingMutationId = item.clientMutationId;
        }
        break;
      }
      case "create_movement": {
        if (!movements.some((movement) => movement.id === item.payload.id)) {
          movements.push({
            id: item.payload.id,
            month_start: item.payload.monthStart,
            occurred_on: item.payload.occurredOn,
            kind: item.payload.kind,
            amount: item.payload.amount,
            description: item.payload.description,
            account_id: item.payload.accountId,
            destination_account_id: item.payload.destinationAccountId,
            category_id: item.payload.categoryId,
            debt_id: item.payload.debtId,
            principal_amount: item.payload.principalAmount,
            interest_amount: item.payload.interestAmount,
            is_adjustment: item.payload.isAdjustment,
            source_month: item.payload.sourceMonth,
            created_by_name: "Tú",
            voided_at: null,
            voided_by_name: null,
            ...pendingFlag(item),
          });
        }
        break;
      }
      case "update_movement": {
        const target = movements.find(
          (movement) => movement.id === item.payload.movementId,
        );
        if (target && target.voided_at === null) {
          target.month_start = item.payload.monthStart;
          target.occurred_on = item.payload.occurredOn;
          target.kind = item.payload.kind;
          target.amount = item.payload.amount;
          target.description = item.payload.description;
          target.account_id = item.payload.accountId;
          target.destination_account_id = item.payload.destinationAccountId;
          target.category_id = item.payload.categoryId;
          target.debt_id = item.payload.debtId;
          target.principal_amount = item.payload.principalAmount;
          target.interest_amount = item.payload.interestAmount;
          target.is_adjustment = item.payload.isAdjustment;
          target.source_month = item.payload.sourceMonth;
          target.pending = true;
          target.pendingMutationId = item.clientMutationId;
        }
        break;
      }
      case "void_movement": {
        const target = movements.find(
          (movement) => movement.id === item.payload.movementId,
        );
        if (target) {
          target.voided_at = item.createdAt;
          target.voided_by_name = "Tú";
          target.pending = true;
          target.pendingMutationId = item.clientMutationId;
        }
        break;
      }
    }
  }

  return { categories, budgets, accounts, debts, movements };
}

export function applyPendingToAccounts(
  accounts: readonly FinanceAccountRow[],
  pending: readonly PendingFinanceOperation[],
): FinanceAccountRow[] {
  return applyPendingOperations(
    {
      openMonthStart: "",
      categories: [],
      budgets: [],
      accounts,
      debts: [],
      movements: [],
    },
    pending,
  ).accounts;
}

export function applyPendingToDebts(
  debts: readonly FinanceDebtRow[],
  pending: readonly PendingFinanceOperation[],
): FinanceDebtRow[] {
  return applyPendingOperations(
    {
      openMonthStart: "",
      categories: [],
      budgets: [],
      accounts: [],
      debts,
      movements: [],
    },
    pending,
  ).debts;
}

export function applyPendingToMovements(
  movements: readonly FinanceMovementRow[],
  pending: readonly PendingFinanceOperation[],
): FinanceMovementRow[] {
  return applyPendingOperations(
    {
      openMonthStart: "",
      categories: [],
      budgets: [],
      accounts: [],
      debts: [],
      movements,
    },
    pending,
  ).movements;
}
