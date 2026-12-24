/**
 * Presupuesto mensual por categoría: disponible, gastado, alertas y totales.
 */

import { isExpenseCategory } from "./catalog.ts";
import { calculateUsagePercent } from "./money.ts";
import type {
  BudgetAlertState,
  BudgetLineView,
  FinanceCategoryRow,
  FinanceMonthBudgetRow,
  FinanceMovementRow,
} from "./types.ts";

export type MovementLike = Pick<
  FinanceMovementRow,
  | "kind"
  | "amount"
  | "category_id"
  | "interest_amount"
  | "voided_at"
  | "month_start"
>;

export function isActiveMovement(movement: Pick<FinanceMovementRow, "voided_at">): boolean {
  return movement.voided_at === null;
}

export function getMovementExpenseAmount(
  movement: Pick<FinanceMovementRow, "kind" | "amount" | "interest_amount">,
): number {
  if (movement.kind === "gasto") {
    return movement.amount;
  }
  if (movement.kind === "pago_deuda") {
    return movement.interest_amount ?? 0;
  }
  return 0;
}

export function getCategorySpent(
  movements: readonly MovementLike[],
  categoryId: string,
): number {
  return movements.reduce((total, movement) => {
    if (movement.voided_at !== null || movement.category_id !== categoryId) {
      return total;
    }
    return total + getMovementExpenseAmount(movement);
  }, 0);
}

export function getMonthIncomeTotal(movements: readonly MovementLike[]): number {
  return movements.reduce(
    (total, movement) =>
      movement.kind === "ingreso" && movement.voided_at === null
        ? total + movement.amount
        : total,
    0,
  );
}

export function getMonthExpenseTotal(movements: readonly MovementLike[]): number {
  return movements.reduce(
    (total, movement) =>
      movement.voided_at === null
        ? total + getMovementExpenseAmount(movement)
        : total,
    0,
  );
}

export function getBudgetAvailable(
  budget: Pick<FinanceMonthBudgetRow, "base_amount" | "adjustment">,
): number {
  return budget.base_amount + budget.adjustment;
}

export function getTotalBudgetAvailable(
  budgets: readonly Pick<FinanceMonthBudgetRow, "base_amount" | "adjustment">[],
): number {
  return budgets.reduce((total, budget) => total + getBudgetAvailable(budget), 0);
}

export function getMonthAvailableBalance(
  budgets: readonly Pick<FinanceMonthBudgetRow, "base_amount" | "adjustment">[],
  movements: readonly MovementLike[],
): number {
  return getTotalBudgetAvailable(budgets) - getMonthExpenseTotal(movements);
}

export function getBudgetAlert(
  available: number,
  spent: number,
): { state: BudgetAlertState; label: string; usagePercent: number | null } {
  const usagePercent = calculateUsagePercent(spent, available);

  if (available <= 0 && spent <= 0) {
    return { state: "sin_presupuesto", label: "Sin presupuesto", usagePercent: null };
  }
  if (available <= 0 && spent > 0) {
    return { state: "excedido", label: "Excedido (100 %)", usagePercent: 100 };
  }
  const percent = usagePercent ?? 0;
  if (spent > available) {
    return { state: "excedido", label: `Excedido (${percent} %)`, usagePercent: percent };
  }
  if (percent >= 100) {
    return { state: "alerta_100", label: "Alerta 100 %", usagePercent: percent };
  }
  if (percent >= 80) {
    return { state: "alerta_80", label: "Alerta 80 %", usagePercent: percent };
  }
  return { state: "normal", label: `${percent} %`, usagePercent: percent };
}

export function buildBudgetLineView(
  category: Pick<
    FinanceCategoryRow,
    "id" | "name" | "system_key" | "archived_at"
  >,
  budget: Pick<FinanceMonthBudgetRow, "base_amount" | "adjustment"> | null,
  spent: number,
): BudgetLineView {
  const baseAmount = budget?.base_amount ?? 0;
  const adjustment = budget?.adjustment ?? 0;
  const available = baseAmount + adjustment;
  const alert = getBudgetAlert(available, spent);
  return {
    categoryId: category.id,
    categoryName: category.name,
    isReserved: category.system_key !== null,
    isArchived: category.archived_at !== null,
    baseAmount,
    adjustment,
    available,
    spent,
    remaining: available - spent,
    usagePercent: alert.usagePercent,
    alertState: alert.state,
    alertLabel: alert.label,
  };
}

/**
 * Líneas de presupuesto del mes: categorías de gasto con fila de presupuesto
 * o con gasto activo en el mes, más categorías activas con base 0 si se pide.
 */
export function buildBudgetLines(
  categories: readonly FinanceCategoryRow[],
  budgets: readonly FinanceMonthBudgetRow[],
  movements: readonly FinanceMovementRow[],
  monthStart: string,
  options: { includeActiveZero?: boolean } = {},
): BudgetLineView[] {
  const budgetsByCategory = new Map(
    budgets
      .filter((budget) => budget.month_start === monthStart)
      .map((budget) => [budget.category_id, budget]),
  );
  const monthMovements = movements.filter((movement) => movement.month_start === monthStart);

  const lines: BudgetLineView[] = [];
  for (const category of categories) {
    if (!isExpenseCategory(category) || category.archived_at !== null) {
      continue;
    }
    const budget = budgetsByCategory.get(category.id) ?? null;
    const spent = getCategorySpent(monthMovements, category.id);
    const hasBudgetRow = budget !== null;
    const hasActivity = spent > 0;
    const includeZero = options.includeActiveZero === true && category.archived_at === null;
    if (!hasBudgetRow && !hasActivity && !includeZero) {
      continue;
    }
    lines.push(buildBudgetLineView(category, budget, spent));
  }

  const reservedOrder: Record<string, number> = { imprevistos: 0, ahorro: 1 };
  lines.sort((a, b) => {
    if (a.isArchived !== b.isArchived) {
      return a.isArchived ? 1 : -1;
    }
    if (a.isReserved !== b.isReserved) {
      return a.isReserved ? -1 : 1;
    }
    const categoryA = categories.find((c) => c.id === a.categoryId);
    const categoryB = categories.find((c) => c.id === b.categoryId);
    if (categoryA?.system_key && categoryB?.system_key) {
      return (
        (reservedOrder[categoryA.system_key] ?? 99) -
        (reservedOrder[categoryB.system_key] ?? 99)
      );
    }
    return a.categoryName.localeCompare(b.categoryName, "es-CO", {
      sensitivity: "base",
    });
  });

  return lines;
}
