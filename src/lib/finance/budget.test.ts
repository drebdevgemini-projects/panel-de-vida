import assert from "node:assert/strict";
import test from "node:test";

import {
  buildBudgetLines,
  buildBudgetLineView,
  getBudgetAlert,
  getCategorySpent,
  getMonthAvailableBalance,
  getMonthExpenseTotal,
  getMonthIncomeTotal,
  getTotalBudgetAvailable,
} from "./budget.ts";
import type {
  FinanceCategoryRow,
  FinanceMonthBudgetRow,
  FinanceMovementRow,
} from "./types.ts";

const categories: FinanceCategoryRow[] = [
  {
    id: "cat-imp",
    name: "Imprevistos",
    is_expense: true,
    system_key: "imprevistos",
    archived_at: null,
  },
  {
    id: "cat-aho",
    name: "Ahorro",
    is_expense: false,
    system_key: "ahorro",
    archived_at: null,
  },
  {
    id: "cat-tra",
    name: "Transporte",
    is_expense: true,
    system_key: null,
    archived_at: null,
  },
  {
    id: "cat-ocio",
    name: "Ocio",
    is_expense: true,
    system_key: null,
    archived_at: "2026-11-01T00:00:00Z",
  },
];

function movement(
  partial: Partial<FinanceMovementRow> & Pick<FinanceMovementRow, "id" | "kind" | "amount">,
): FinanceMovementRow {
  return {
    month_start: "2026-12-01",
    occurred_on: "2026-12-02",
    description: "Movimiento",
    account_id: "acc-1",
    destination_account_id: null,
    category_id: null,
    debt_id: null,
    principal_amount: null,
    interest_amount: null,
    is_adjustment: false,
    source_month: null,
    created_by_name: "David",
    voided_at: null,
    voided_by_name: null,
    ...partial,
  };
}

test("bandas de alerta 80/100 y excedido", () => {
  assert.deepEqual(getBudgetAlert(100000, 79000), {
    state: "normal",
    label: "79 %",
    usagePercent: 79,
  });
  assert.deepEqual(getBudgetAlert(100000, 80000), {
    state: "alerta_80",
    label: "Alerta 80 %",
    usagePercent: 80,
  });
  assert.deepEqual(getBudgetAlert(100000, 99000), {
    state: "alerta_80",
    label: "Alerta 80 %",
    usagePercent: 99,
  });
  assert.deepEqual(getBudgetAlert(100000, 100000), {
    state: "alerta_100",
    label: "Alerta 100 %",
    usagePercent: 100,
  });
  assert.deepEqual(getBudgetAlert(100000, 120000), {
    state: "excedido",
    label: "Excedido (120 %)",
    usagePercent: 120,
  });
});

test("disponible cero o negativo", () => {
  assert.deepEqual(getBudgetAlert(0, 0), {
    state: "sin_presupuesto",
    label: "Sin presupuesto",
    usagePercent: null,
  });
  assert.deepEqual(getBudgetAlert(-50000, 0), {
    state: "sin_presupuesto",
    label: "Sin presupuesto",
    usagePercent: null,
  });
  assert.deepEqual(getBudgetAlert(0, 10000), {
    state: "excedido",
    label: "Excedido (100 %)",
    usagePercent: 100,
  });
  assert.deepEqual(getBudgetAlert(-50000, 10000), {
    state: "excedido",
    label: "Excedido (100 %)",
    usagePercent: 100,
  });
});

test("construye línea de presupuesto con ajuste negativo", () => {
  const line = buildBudgetLineView(
    categories[2],
    { base_amount: 350000, adjustment: -70000 },
    80000,
  );
  assert.equal(line.available, 280000);
  assert.equal(line.spent, 80000);
  assert.equal(line.remaining, 200000);
  assert.equal(line.alertState, "normal");
  assert.equal(line.isReserved, false);
});

test("suma gasto por categoría solo activo e incluye pagos de deuda", () => {
  const movements = [
    movement({ id: "1", kind: "gasto", amount: 100000, category_id: "cat-tra" }),
    movement({
      id: "2",
      kind: "gasto",
      amount: 50000,
      category_id: "cat-tra",
      is_adjustment: true,
      source_month: "2026-11-01",
    }),
    movement({
      id: "3",
      kind: "gasto",
      amount: 999999,
      category_id: "cat-tra",
      voided_at: "2026-12-03T00:00:00Z",
    }),
    movement({
      id: "4",
      kind: "pago_deuda",
      amount: 120000,
      principal_amount: 100000,
      interest_amount: 20000,
      category_id: "cat-tra",
    }),
    movement({
      id: "5",
      kind: "ingreso",
      amount: 800000,
    }),
  ];
  assert.equal(getCategorySpent(movements, "cat-tra"), 270000);
  assert.equal(getMonthIncomeTotal(movements), 800000);
  assert.equal(getMonthExpenseTotal(movements), 270000);
  assert.equal(getCategorySpent(movements, "cat-imp"), 0);
});

test("totales de presupuesto y saldo disponible del mes", () => {
  const budgets: FinanceMonthBudgetRow[] = [
    { month_start: "2026-12-01", category_id: "cat-tra", base_amount: 350000, adjustment: 0 },
    { month_start: "2026-12-01", category_id: "cat-imp", base_amount: 100000, adjustment: -70000 },
  ];
  const movements = [
    movement({ id: "g", kind: "gasto", amount: 150000, category_id: "cat-tra" }),
    movement({
      id: "p",
      kind: "pago_deuda",
      amount: 120000,
      principal_amount: 100000,
      interest_amount: 20000,
      category_id: "cat-imp",
    }),
  ];
  assert.equal(getTotalBudgetAvailable(budgets), 380000);
  assert.equal(getMonthAvailableBalance(budgets, movements), 110000);
});

test("líneas del mes: categorías con presupuesto o gasto, sin Ahorro", () => {
  const budgets: FinanceMonthBudgetRow[] = [
    { month_start: "2026-12-01", category_id: "cat-tra", base_amount: 300000, adjustment: 0 },
  ];
  const movements = [
    movement({ id: "1", kind: "gasto", amount: 50000, category_id: "cat-imp" }),
    movement({ id: "2", kind: "gasto", amount: 100000, category_id: "cat-tra" }),
    movement({ id: "3", kind: "gasto", amount: 70000, category_id: "cat-ocio" }),
  ];
  const lines = buildBudgetLines(categories, budgets, movements, "2026-12-01");
  assert.deepEqual(
    lines.map((line) => line.categoryId),
    ["cat-imp", "cat-tra"],
  );
  assert.equal(lines[0].available, 0);
  assert.equal(lines[0].alertState, "excedido");
  assert.equal(lines[1].spent, 100000);
  assert.equal(lines[1].available, 300000);

  const active = buildBudgetLines(categories, budgets, movements, "2026-12-01", {
    includeActiveZero: true,
  });
  assert.deepEqual(
    active.map((line) => line.categoryId),
    ["cat-imp", "cat-tra"],
  );

  const noMovements = buildBudgetLines(categories, [], [], "2026-12-01", {
    includeActiveZero: true,
  });
  assert.equal(noMovements.length, 2);
  assert.equal(noMovements.every((line) => line.alertState === "sin_presupuesto"), true);
});
