/**
 * Vista previa del cierre manual de mes. Replica las fórmulas de la RPC
 * `finance_close_month`: sobrantes a Ahorro, excesos como ajuste negativo de
 * la misma categoría en el mes siguiente y patrimonio neto real.
 */

import { getNetWorth } from "./balances.ts";
import {
  getCategorySpent,
  getMonthExpenseTotal,
  getMonthIncomeTotal,
  getTotalBudgetAvailable,
} from "./budget.ts";
import { addMonthsToStart, formatMonthLabel } from "./dates.ts";
import type {
  ClosurePreview,
  ClosurePreviewLine,
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceDebtRow,
  FinanceMonthBudgetRow,
  FinanceMovementRow,
} from "./types.ts";

export interface ClosurePreviewInput {
  monthStart: string;
  categories: readonly FinanceCategoryRow[];
  budgets: readonly FinanceMonthBudgetRow[];
  movements: readonly FinanceMovementRow[];
  accounts?: readonly FinanceAccountRow[];
  debts?: readonly FinanceDebtRow[];
  priorSavings?: number;
}

export function buildClosurePreview(input: ClosurePreviewInput): ClosurePreview {
  const {
    monthStart,
    categories,
    accounts = [],
    debts = [],
    priorSavings = 0,
  } = input;
  const budgets = input.budgets.filter((budget) => budget.month_start === monthStart);
  const movements = input.movements.filter((movement) => movement.month_start === monthStart);

  const budgetByCategory = new Map(
    budgets.map((budget) => [budget.category_id, budget]),
  );
  const categoryById = new Map(categories.map((category) => [category.id, category]));

  const lines: ClosurePreviewLine[] = [];
  for (const category of categories) {
    if (!category.is_expense) {
      continue;
    }
    const budget = budgetByCategory.get(category.id);
    const spent = getCategorySpent(movements, category.id);
    if (!budget && spent === 0) {
      continue;
    }
    const available = budget ? budget.base_amount + budget.adjustment : 0;
    const surplus = Math.max(available - spent, 0);
    const excess = Math.max(spent - available, 0);
    lines.push({
      categoryId: category.id,
      categoryName: category.name,
      available,
      spent,
      surplus,
      excess,
      nextAdjustment: excess > 0 ? -excess : 0,
    });
  }

  // Una categoría con movimientos pero sin fila vigente de categoría no debería
  // existir por FK; se conserva el orden estable por nombre para la vista.
  lines.sort((a, b) => {
    const categoryA = categoryById.get(a.categoryId);
    const categoryB = categoryById.get(b.categoryId);
    const reservedA = categoryA?.system_key ? 0 : 1;
    const reservedB = categoryB?.system_key ? 0 : 1;
    if (reservedA !== reservedB) {
      return reservedA - reservedB;
    }
    if (categoryA?.system_key === "imprevistos") {
      return -1;
    }
    if (categoryB?.system_key === "imprevistos") {
      return 1;
    }
    return a.categoryName.localeCompare(b.categoryName, "es-CO", {
      sensitivity: "base",
    });
  });

  const incomeTotal = getMonthIncomeTotal(movements);
  const expenseTotal = getMonthExpenseTotal(movements);
  const availableTotal = getTotalBudgetAvailable(budgets);
  const surplusTotal = lines.reduce((total, line) => total + line.surplus, 0);
  const nextMonthStart = addMonthsToStart(monthStart, 1);
  const adjustmentByCategory = new Map(
    lines.map((line) => [line.categoryId, line.nextAdjustment]),
  );

  const nextMonthBudgets = categories
    .filter((category) => category.is_expense && category.archived_at === null)
    .map((category) => ({
      categoryId: category.id,
      baseAmount: 0,
      adjustment: adjustmentByCategory.get(category.id) ?? 0,
    }));

  return {
    monthStart,
    nextMonthStart,
    lines,
    incomeTotal,
    expenseTotal,
    availableTotal,
    surplusTotal,
    savingsAccumulated: priorSavings + surplusTotal,
    netWorth: getNetWorth(accounts, debts, input.movements),
    nextMonthBudgets,
  };
}

export function formatAdjustmentLabel(monthStartIso: string): string {
  const label = formatMonthLabel(monthStartIso);
  return label ? `Ajuste de ${label.charAt(0).toLocaleLowerCase("es-CO")}${label.slice(1)}` : "";
}

export function getLineLabel(line: Pick<ClosurePreviewLine, "surplus" | "excess">): string {
  if (line.excess > 0) {
    return "Exceso";
  }
  if (line.surplus > 0) {
    return "Sobrante";
  }
  return "Sin diferencia";
}
