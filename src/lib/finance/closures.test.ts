import assert from "node:assert/strict";
import test from "node:test";

import {
  buildClosurePreview,
  formatAdjustmentLabel,
  getLineLabel,
} from "./closures.ts";
import type {
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceDebtRow,
  FinanceMonthBudgetRow,
  FinanceMovementRow,
} from "./types.ts";

const categories: FinanceCategoryRow[] = [
  { id: "imp", name: "Imprevistos", is_expense: true, system_key: "imprevistos", archived_at: null },
  { id: "aho", name: "Ahorro", is_expense: false, system_key: "ahorro", archived_at: null },
  { id: "tra", name: "Transporte", is_expense: true, system_key: null, archived_at: null },
  { id: "sal", name: "Salud", is_expense: true, system_key: null, archived_at: null },
  { id: "ocio", name: "Ocio", is_expense: true, system_key: null, archived_at: "2026-11-01T00:00:00Z" },
];

const budgets: FinanceMonthBudgetRow[] = [
  { month_start: "2026-12-01", category_id: "tra", base_amount: 350000, adjustment: 0 },
  { month_start: "2026-12-01", category_id: "imp", base_amount: 100000, adjustment: 0 },
  { month_start: "2026-12-01", category_id: "sal", base_amount: 0, adjustment: -20000 },
  { month_start: "2026-11-01", category_id: "tra", base_amount: 200000, adjustment: 0 },
];

function mov(
  partial: Partial<FinanceMovementRow> & Pick<FinanceMovementRow, "id" | "kind" | "amount">,
): FinanceMovementRow {
  return {
    month_start: "2026-12-01",
    occurred_on: "2026-12-02",
    description: "Movimiento",
    account_id: "acc",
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

const movements: FinanceMovementRow[] = [
  mov({ id: "nov", month_start: "2026-11-01", occurred_on: "2026-11-10", kind: "ingreso", amount: 100000 }),
  mov({ id: "ing", kind: "ingreso", amount: 800000 }),
  mov({ id: "g-tra", kind: "gasto", amount: 300000, category_id: "tra" }),
  mov({ id: "g-imp", kind: "gasto", amount: 150000, category_id: "imp" }),
  mov({ id: "pago", kind: "pago_deuda", amount: 120000, category_id: "imp", debt_id: "debt", principal_amount: 100000, interest_amount: 20000 }),
  mov({ id: "g-sal", kind: "gasto", amount: 50000, category_id: "sal" }),
  mov({ id: "g-ocio", kind: "gasto", amount: 999999, category_id: "ocio", voided_at: "2026-12-03T00:00:00Z" }),
];

const accounts: FinanceAccountRow[] = [
  { id: "acc", name: "Cuenta principal", kind: "cuenta", initial_balance: 1000000, archived_at: null },
  { id: "acc-ahorro", name: "Ahorro antiguo", kind: "ahorro", initial_balance: 100000, archived_at: "2026-11-01T00:00:00Z" },
];

const debts: FinanceDebtRow[] = [
  { id: "debt", name: "Crédito", initial_amount: 200000, installment_amount: 50000, due_date: null, notes: null },
];

test("vista previa de cierre replica sobrantes, excesos y ajustes", () => {
  const preview = buildClosurePreview({
    monthStart: "2026-12-01",
    categories,
    budgets,
    movements,
    accounts,
    debts,
    priorSavings: 5000,
  });

  assert.equal(preview.nextMonthStart, "2027-01-01");
  assert.equal(preview.incomeTotal, 800000);
  assert.equal(preview.expenseTotal, 620000);
  assert.equal(preview.availableTotal, 430000);
  assert.equal(preview.surplusTotal, 50000);
  assert.equal(preview.savingsAccumulated, 55000);
  assert.equal(preview.netWorth, 1280000);

  const tra = preview.lines.find((line) => line.categoryId === "tra")!;
  assert.deepEqual(tra, {
    categoryId: "tra",
    categoryName: "Transporte",
    available: 350000,
    spent: 300000,
    surplus: 50000,
    excess: 0,
    nextAdjustment: 0,
  });

  const imp = preview.lines.find((line) => line.categoryId === "imp")!;
  assert.equal(imp.available, 100000);
  assert.equal(imp.spent, 270000);
  assert.equal(imp.surplus, 0);
  assert.equal(imp.excess, 170000);
  assert.equal(imp.nextAdjustment, -170000);

  const sal = preview.lines.find((line) => line.categoryId === "sal")!;
  assert.equal(sal.available, -20000);
  assert.equal(sal.spent, 50000);
  assert.equal(sal.excess, 70000);
  assert.equal(sal.nextAdjustment, -70000);

  assert.equal(preview.lines.some((line) => line.categoryId === "aho"), false);
  assert.equal(preview.lines.some((line) => line.categoryId === "ocio"), false);

  assert.deepEqual(preview.nextMonthBudgets, [
    { categoryId: "imp", baseAmount: 0, adjustment: -170000 },
    { categoryId: "tra", baseAmount: 0, adjustment: 0 },
    { categoryId: "sal", baseAmount: 0, adjustment: -70000 },
  ]);
});

test("disponible cero con gasto: todo es exceso", () => {
  const preview = buildClosurePreview({
    monthStart: "2026-12-01",
    categories,
    budgets: [],
    movements: [mov({ id: "g", kind: "gasto", amount: 40000, category_id: "tra" })],
  });
  const line = preview.lines[0];
  assert.equal(line.available, 0);
  assert.equal(line.surplus, 0);
  assert.equal(line.excess, 40000);
  assert.equal(line.nextAdjustment, -40000);
  assert.equal(preview.surplusTotal, 0);
  assert.equal(preview.savingsAccumulated, 0);
});

test("etiquetas de ajuste y diferencia", () => {
  assert.equal(formatAdjustmentLabel("2026-12-01"), "Ajuste de diciembre de 2026");
  assert.equal(getLineLabel({ surplus: 10, excess: 0 }), "Sobrante");
  assert.equal(getLineLabel({ surplus: 0, excess: 10 }), "Exceso");
  assert.equal(getLineLabel({ surplus: 0, excess: 0 }), "Sin diferencia");
});
