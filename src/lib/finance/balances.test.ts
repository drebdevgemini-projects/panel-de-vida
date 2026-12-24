import assert from "node:assert/strict";
import test from "node:test";

import {
  buildAccountBalanceViews,
  buildDebtBalanceViews,
  buildDebtPaymentHistory,
  canSetDebtInitialAmount,
  getAccountBalance,
  getDebtPaid,
  getDebtRemaining,
  getNetWorth,
  validateDebtPaymentAgainstBalance,
  type BalanceMovement,
} from "./balances.ts";
import type { FinanceAccountRow, FinanceDebtRow } from "./types.ts";

const account: FinanceAccountRow = {
  id: "acc-1",
  name: "Cuenta principal",
  kind: "cuenta",
  initial_balance: 1000000,
  archived_at: null,
};

const savings: FinanceAccountRow = {
  id: "acc-2",
  name: "Ahorro meta",
  kind: "ahorro",
  initial_balance: 0,
  archived_at: "2026-11-01T00:00:00Z",
};

const debt: FinanceDebtRow = {
  id: "debt-1",
  name: "Crédito",
  initial_amount: 200000,
  installment_amount: 50000,
  due_date: null,
  notes: null,
};

function movement(
  partial: Partial<BalanceMovement> & Pick<BalanceMovement, "id" | "kind" | "amount">,
): BalanceMovement {
  return {
    account_id: "acc-1",
    destination_account_id: null,
    debt_id: null,
    principal_amount: null,
    interest_amount: null,
    voided_at: null,
    ...partial,
  };
}

test("saldo de cuenta con ingresos, gastos, transferencias y pagos", () => {
  const movements: BalanceMovement[] = [
    movement({ id: "1", kind: "ingreso", amount: 800000, account_id: "acc-1" }),
    movement({ id: "2", kind: "gasto", amount: 150000, account_id: "acc-1" }),
    movement({
      id: "3",
      kind: "pago_deuda",
      amount: 120000,
      account_id: "acc-1",
      debt_id: "debt-1",
      principal_amount: 100000,
      interest_amount: 20000,
    }),
    movement({
      id: "4",
      kind: "transferencia",
      amount: 25000,
      account_id: "acc-1",
      destination_account_id: "acc-2",
    }),
    movement({
      id: "5",
      kind: "ingreso",
      amount: 999999,
      account_id: "acc-1",
      voided_at: "2026-12-05T00:00:00Z",
    }),
  ];
  assert.equal(getAccountBalance(account, movements), 1505000);
  assert.equal(getAccountBalance(savings, movements), 25000);
  const views = buildAccountBalanceViews([account, savings], movements);
  assert.equal(views[0].balance, 1505000);
  assert.equal(views[0].isNegative, false);
  assert.equal(views[1].balance, 25000);
});

test("cuenta con saldo negativo se marca pero no se bloquea", () => {
  const movements = [
    movement({ id: "1", kind: "gasto", amount: 1200000, account_id: "acc-1" }),
  ];
  const view = buildAccountBalanceViews([account], movements)[0];
  assert.equal(view.balance, -200000);
  assert.equal(view.isNegative, true);
});

test("saldo de deuda: solo capital de pagos activos", () => {
  const movements: BalanceMovement[] = [
    movement({
      id: "1",
      kind: "pago_deuda",
      amount: 120000,
      debt_id: "debt-1",
      principal_amount: 100000,
      interest_amount: 20000,
    }),
    movement({
      id: "2",
      kind: "pago_deuda",
      amount: 50000,
      debt_id: "debt-1",
      principal_amount: 50000,
      interest_amount: 0,
      voided_at: "2026-12-06T00:00:00Z",
    }),
    movement({
      id: "3",
      kind: "pago_deuda",
      amount: 100000,
      debt_id: "debt-1",
      principal_amount: 100000,
      interest_amount: 0,
    }),
  ];
  assert.equal(getDebtPaid("debt-1", movements), 200000);
  assert.equal(getDebtRemaining(debt, movements), 0);
  const view = buildDebtBalanceViews([debt], movements)[0];
  assert.equal(view.isPaidOff, true);
  assert.equal(view.paid, 200000);
  assert.equal(view.remaining, 0);
  assert.equal(canSetDebtInitialAmount("debt-1", 150000, movements), false);
  assert.equal(canSetDebtInitialAmount("debt-1", 200000, movements), true);
});

test("valida pago contra saldo pendiente", () => {
  const movements: BalanceMovement[] = [
    movement({
      id: "1",
      kind: "pago_deuda",
      amount: 120000,
      debt_id: "debt-1",
      principal_amount: 100000,
      interest_amount: 20000,
    }),
  ];
  assert.equal(
    validateDebtPaymentAgainstBalance(debt, movements, 100000, 20000),
    "ok",
  );
  assert.equal(
    validateDebtPaymentAgainstBalance(debt, movements, 100001, 0),
    "finance_debt_invalid",
  );
  assert.equal(
    validateDebtPaymentAgainstBalance(debt, movements, 50000, 0, "1"),
    "ok",
  );
  const paid = [
    ...movements,
    movement({
      id: "2",
      kind: "pago_deuda",
      amount: 100000,
      debt_id: "debt-1",
      principal_amount: 100000,
      interest_amount: 0,
    }),
  ];
  assert.equal(
    validateDebtPaymentAgainstBalance(debt, paid, 1, 0),
    "finance_debt_paid",
  );
  assert.equal(
    validateDebtPaymentAgainstBalance(debt, movements, -1, 0),
    "finance_debt_invalid",
  );
});

test("patrimonio neto incluye cuentas archivadas y resta deudas", () => {
  const movements: BalanceMovement[] = [
    movement({ id: "1", kind: "ingreso", amount: 500000, account_id: "acc-1" }),
    movement({
      id: "2",
      kind: "transferencia",
      amount: 25000,
      account_id: "acc-1",
      destination_account_id: "acc-2",
    }),
    movement({
      id: "3",
      kind: "pago_deuda",
      amount: 120000,
      account_id: "acc-1",
      debt_id: "debt-1",
      principal_amount: 100000,
      interest_amount: 20000,
    }),
  ];
  // acc-1: 1,000,000 + 500,000 - 25,000 - 120,000 = 1,355,000
  // acc-2: 25,000; deuda pendiente: 200,000 - 100,000 = 100,000
  assert.equal(getNetWorth([account, savings], [debt], movements), 1280000);
});

test("historial de abonos incluye anulados y ordena por fecha", () => {
  const fullMovements = [
    {
      id: "m1",
      month_start: "2026-12-01",
      occurred_on: "2026-12-02",
      kind: "pago_deuda" as const,
      amount: 120000,
      description: "Cuota 1",
      account_id: "acc-1",
      destination_account_id: null,
      category_id: "cat-imp",
      debt_id: "debt-1",
      principal_amount: 100000,
      interest_amount: 20000,
      is_adjustment: false,
      source_month: null,
      created_by_name: "David",
      voided_at: null,
      voided_by_name: null,
    },
    {
      id: "m2",
      month_start: "2026-12-01",
      occurred_on: "2026-12-10",
      kind: "pago_deuda" as const,
      amount: 50000,
      description: "Cuota 2",
      account_id: "acc-1",
      destination_account_id: null,
      category_id: null,
      debt_id: "debt-1",
      principal_amount: 50000,
      interest_amount: 0,
      is_adjustment: false,
      source_month: null,
      created_by_name: "Ana",
      voided_at: "2026-12-11T00:00:00Z",
      voided_by_name: "David",
    },
    {
      id: "m3",
      month_start: "2026-12-01",
      occurred_on: "2026-12-03",
      kind: "ingreso" as const,
      amount: 1000,
      description: "No es pago",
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
    },
  ];
  const history = buildDebtPaymentHistory("debt-1", fullMovements, [account]);
  assert.equal(history.length, 2);
  assert.equal(history[0].movementId, "m2");
  assert.equal(history[0].voidedAt !== null, true);
  assert.equal(history[0].accountName, "Cuenta principal");
  assert.equal(history[1].movementId, "m1");
  assert.equal(history[1].interestAmount, 20000);
});
