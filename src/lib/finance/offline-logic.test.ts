import assert from "node:assert/strict";
import test from "node:test";

import {
  applyPendingOperations,
  sortPendingForSync,
  type FinanceOverlayBase,
} from "./offline-logic.ts";
import {
  countPendingOperations,
  isOfflineQueueableOperation,
  isPendingQueueFull,
  isPendingFinanceOperation,
  MAX_PENDING_FINANCE_OPERATIONS,
  type PendingFinanceOperation,
} from "./offline-types.ts";

const ID_USER = "11111111-1111-4111-8111-111111111111";
const ID_CAT = "22222222-2222-4222-8222-222222222222";
const ID_CAT2 = "33333333-3333-4333-8333-333333333333";
const ID_ACC = "44444444-4444-4444-8444-444444444444";
const ID_DEBT = "55555555-5555-4555-8555-555555555555";
const ID_MOV = "66666666-6666-4666-8666-666666666666";

let sequence = 0;
function mutationId(): string {
  sequence += 1;
  return `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
}

function pending(
  overrides: Partial<PendingFinanceOperation> &
    Pick<PendingFinanceOperation, "operation" | "payload">,
  seq: number,
  createdAt = "2026-12-24T10:00:00.000Z",
): PendingFinanceOperation {
  return {
    clientMutationId: mutationId(),
    userId: ID_USER,
    sequence: seq,
    createdAt,
    status: "pendiente",
    errorMessage: null,
    ...overrides,
  } as PendingFinanceOperation;
}

const base: FinanceOverlayBase = {
  openMonthStart: "2026-12-01",
  categories: [
    { id: "imp", name: "Imprevistos", is_expense: true, system_key: "imprevistos", archived_at: null },
    { id: "aho", name: "Ahorro", is_expense: false, system_key: "ahorro", archived_at: null },
    { id: "tra", name: "Transporte", is_expense: true, system_key: null, archived_at: null },
  ],
  budgets: [
    { month_start: "2026-12-01", category_id: "tra", base_amount: 300000, adjustment: 0 },
    { month_start: "2026-11-01", category_id: "tra", base_amount: 250000, adjustment: -10000 },
  ],
  accounts: [
    { id: ID_ACC, name: "Cuenta principal", kind: "cuenta", initial_balance: 100000, archived_at: null },
  ],
  debts: [
    { id: ID_DEBT, name: "Crédito", initial_amount: 500000, installment_amount: null, due_date: null, notes: null },
  ],
  movements: [],
  previousBudgets: [
    { month_start: "2026-11-01", category_id: "tra", base_amount: 250000, adjustment: -10000 },
  ],
};

test("operaciones encolables excluyen cierre y desconocidas", () => {
  assert.equal(isOfflineQueueableOperation("create_movement"), true);
  assert.equal(isOfflineQueueableOperation("set_budget"), true);
  assert.equal(isOfflineQueueableOperation("close_month"), false);
  assert.equal(isOfflineQueueableOperation("cobrar"), false);
});

test("límite de 200 pendientes", () => {
  assert.equal(isPendingQueueFull(MAX_PENDING_FINANCE_OPERATIONS - 1), false);
  assert.equal(isPendingQueueFull(MAX_PENDING_FINANCE_OPERATIONS), true);
});

test("validación del sobre en IndexedDB", () => {
  const valid = pending(
    { operation: "create_category", payload: { id: ID_CAT, name: "Salud" } },
    1,
  );
  assert.equal(isPendingFinanceOperation(valid), true);
  assert.equal(isPendingFinanceOperation({ ...valid, userId: "malo" }), false);
  assert.equal(isPendingFinanceOperation({ ...valid, operation: "close_month" }), false);
  assert.equal(
    isPendingFinanceOperation({ ...valid, status: "otra" }),
    false,
  );
  assert.equal(
    isPendingFinanceOperation({
      ...valid,
      operation: "create_movement",
      payload: { id: ID_MOV, monthStart: "2026-12-01" },
    }),
    false,
  );
});

test("conteo de pendientes y rechazados", () => {
  const items = [
    pending({ operation: "create_category", payload: { id: ID_CAT, name: "A" } }, 1),
    pending(
      { operation: "create_category", payload: { id: ID_CAT2, name: "B" }, status: "rechazado", errorMessage: "Error" },
      2,
    ),
  ];
  assert.deepEqual(countPendingOperations(items), { pending: 1, rejected: 1 });
});

test("orden FIFO por secuencia y excluye rechazados", () => {
  const a = pending({ operation: "create_category", payload: { id: ID_CAT, name: "A" } }, 2);
  const b = pending({ operation: "create_category", payload: { id: ID_CAT2, name: "B" } }, 1);
  const c = pending(
    { operation: "create_category", payload: { id: ID_CAT, name: "C" }, status: "rechazado" },
    0,
  );
  const sorted = sortPendingForSync([a, b, c]);
  assert.deepEqual(sorted.map((item) => item.sequence), [1, 2]);
});

test("overlay aplica alta/edición/archivo de categoría y presupuesto", () => {
  const ops = [
    pending({ operation: "create_category", payload: { id: ID_CAT, name: "Salud" } }, 1),
    pending({ operation: "set_budget", payload: { monthStart: "2026-12-01", items: [{ categoryId: ID_CAT, baseAmount: 120000 }] } }, 2),
    pending({ operation: "update_category", payload: { categoryId: ID_CAT, name: "Salud y recreación" } }, 3),
    pending({ operation: "archive_category", payload: { categoryId: ID_CAT } }, 4),
  ];
  const result = applyPendingOperations(base, ops);
  const created = result.categories.find((category) => category.id === ID_CAT)!;
  assert.equal(created.name, "Salud y recreación");
  assert.equal(created.archived_at, "2026-12-24T10:00:00.000Z");
  assert.equal(created.pending, true);
  const budget = result.budgets.find(
    (row) => row.month_start === "2026-12-01" && row.category_id === ID_CAT,
  )!;
  assert.equal(budget.base_amount, 120000);
  assert.equal(budget.pending, true);
  // No muta la base original
  assert.equal(base.categories.some((category) => category.id === ID_CAT), false);
  assert.equal(base.budgets.some((row) => row.category_id === ID_CAT), false);
});

test("overlay ignora rechazados y revierte la vista", () => {
  const op = pending({ operation: "create_category", payload: { id: ID_CAT, name: "Temporal" } }, 1);
  const applied = applyPendingOperations(base, [op]);
  assert.equal(applied.categories.some((category) => category.id === ID_CAT), true);
  const rejected = { ...op, status: "rechazado" as const, errorMessage: "El mes está cerrado." };
  const reverted = applyPendingOperations(base, [rejected]);
  assert.equal(reverted.categories.some((category) => category.id === ID_CAT), false);
});

test("overlay copia presupuesto del mes anterior solo a categorías activas", () => {
  const ops = [
    pending({ operation: "copy_previous_budget", payload: { monthStart: "2026-12-01" } }, 1),
  ];
  const result = applyPendingOperations(base, ops);
  const active = result.budgets.find(
    (row) => row.month_start === "2026-12-01" && row.category_id === "tra",
  )!;
  assert.equal(active.base_amount, 250000);
  assert.equal(active.pending, true);
  assert.equal(
    result.budgets.some((row) => row.month_start === "2026-12-01" && row.category_id === "aho"),
    false,
  );
});

test("overlay de cuentas, deudas y movimientos", () => {
  const ops = [
    pending(
      {
        operation: "create_movement",
        payload: {
          id: ID_MOV,
          monthStart: "2026-12-01",
          kind: "gasto",
          amount: 50000,
          occurredOn: "2026-12-02",
          description: "Mercado",
          accountId: ID_ACC,
          destinationAccountId: null,
          categoryId: "tra",
          debtId: null,
          principalAmount: null,
          interestAmount: null,
          isAdjustment: false,
          sourceMonth: null,
        },
      },
      1,
    ),
    pending(
      {
        operation: "update_movement",
        payload: {
          movementId: ID_MOV,
          monthStart: "2026-12-01",
          kind: "gasto",
          amount: 60000,
          occurredOn: "2026-12-03",
          description: "Mercado actualizado",
          accountId: ID_ACC,
          destinationAccountId: null,
          categoryId: "tra",
          debtId: null,
          principalAmount: null,
          interestAmount: null,
          isAdjustment: false,
          sourceMonth: null,
        },
      },
      2,
    ),
    pending({ operation: "void_movement", payload: { movementId: ID_MOV } }, 3),
    pending(
      { operation: "update_account", payload: { accountId: ID_ACC, name: "Cuenta nómina", initialBalance: 200000 } },
      4,
    ),
    pending(
      {
        operation: "create_account",
        payload: { id: ID_CAT2, name: "Ahorro viaje", kind: "ahorro", initialBalance: 0 },
      },
      5,
    ),
    pending(
      {
        operation: "update_debt",
        payload: { debtId: ID_DEBT, name: "Crédito hogar", initialAmount: 600000, installmentAmount: 100000, dueDate: null, notes: null },
      },
      6,
    ),
  ];
  const result = applyPendingOperations(base, ops);
  const movement = result.movements[0];
  assert.equal(movement.kind, "gasto");
  assert.equal(movement.amount, 60000);
  assert.equal(movement.description, "Mercado actualizado");
  assert.equal(movement.voided_at, "2026-12-24T10:00:00.000Z");
  assert.equal(movement.pending, true);
  assert.equal(result.accounts[0].name, "Cuenta nómina");
  assert.equal(result.accounts[0].initial_balance, 200000);
  assert.equal(result.accounts.some((account) => account.id === ID_CAT2 && account.kind === "ahorro"), true);
  assert.equal(result.debts[0].name, "Crédito hogar");
  assert.equal(result.debts[0].initial_amount, 600000);
});
