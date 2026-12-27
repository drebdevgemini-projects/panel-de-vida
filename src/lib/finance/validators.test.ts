import assert from "node:assert/strict";
import test from "node:test";

import {
  createFinanceCloseMonthSchema,
  decodeJsonFormValue,
  financeAccountFormSchema,
  financeBudgetFormSchema,
  financeCategoryCreateSchema,
  financeCategoryUpdateSchema,
  financeDebtFormSchema,
  financeMovementFormSchema,
  isValidUuid,
} from "./validators.ts";

const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const ID3 = "33333333-3333-4333-8333-333333333333";

test("categorías: nombre obligatorio, recortado y máximo 60", () => {
  assert.equal(financeCategoryCreateSchema.parse({ name: "  Transporte  " }).name, "Transporte");
  assert.equal(financeCategoryCreateSchema.safeParse({ name: "" }).success, false);
  assert.equal(financeCategoryCreateSchema.safeParse({ name: "x".repeat(61) }).success, false);
  assert.equal(
    financeCategoryUpdateSchema.safeParse({ categoryId: ID1, name: "Salud" }).success,
    true,
  );
  assert.equal(isValidUuid(ID1), true);
  assert.equal(isValidUuid("no-uuid"), false);
});

test("presupuesto: montos con puntos o vacíos como cero y duplicados rechazados", () => {
  const parsed = financeBudgetFormSchema.parse({
    monthStart: "2026-12-01",
    items: JSON.stringify([
      { categoryId: ID1, baseAmount: "350.000" },
      { categoryId: ID2, baseAmount: "" },
    ]),
  });
  assert.deepEqual(parsed.items, [
    { categoryId: ID1, baseAmount: 350000 },
    { categoryId: ID2, baseAmount: 0 },
  ]);
  const dup = financeBudgetFormSchema.safeParse({
    monthStart: "2026-12-01",
    items: [
      { categoryId: ID1, baseAmount: 1 },
      { categoryId: ID1, baseAmount: 2 },
    ],
  });
  assert.equal(dup.success, false);
  const negative = financeBudgetFormSchema.safeParse({
    monthStart: "2026-12-01",
    items: [{ categoryId: ID1, baseAmount: "-1" }],
  });
  assert.equal(negative.success, false);
  assert.equal(decodeJsonFormValue("no-json"), "no-json");
});

test("cuenta: tipo válido y saldo inicial entero", () => {
  const valid = financeAccountFormSchema.parse({
    name: "Cuenta principal",
    kind: "cuenta",
    initialBalance: "1.000.000",
  });
  assert.equal(valid.initialBalance, 1000000);
  assert.equal(valid.accountId, null);
  assert.equal(
    financeAccountFormSchema.safeParse({
      name: "Mala",
      kind: "banco",
      initialBalance: 0,
    }).success,
    false,
  );
  assert.equal(
    financeAccountFormSchema.safeParse({
      name: "Mala",
      kind: "ahorro",
      initialBalance: -1,
    }).success,
    false,
  );
});

test("deuda: saldo inicial mayor que cero, cuota opcional y notas", () => {
  const valid = financeDebtFormSchema.parse({
    name: "Crédito",
    initialAmount: "200.000",
    installmentAmount: "50.000",
    dueDate: "2026-12-31",
    notes: "   ",
  });
  assert.equal(valid.initialAmount, 200000);
  assert.equal(valid.installmentAmount, 50000);
  assert.equal(valid.dueDate, "2026-12-31");
  assert.equal(valid.notes, null);
  assert.equal(
    financeDebtFormSchema.safeParse({
      name: "Crédito",
      initialAmount: 0,
      installmentAmount: null,
      dueDate: "",
      notes: "",
    }).success,
    false,
  );
  assert.equal(
    financeDebtFormSchema.safeParse({
      name: "Crédito",
      initialAmount: 100,
      installmentAmount: 0,
      dueDate: "",
      notes: "",
    }).success,
    false,
  );
  assert.equal(
    financeDebtFormSchema.safeParse({
      name: "Crédito",
      initialAmount: 100,
      installmentAmount: null,
      dueDate: "2026-02-30",
      notes: "",
    }).success,
    false,
  );
});

function movement(overrides: Record<string, unknown> = {}) {
  return {
    monthStart: "2026-12-01",
    kind: "gasto",
    amount: 100000,
    occurredOn: "2026-12-02",
    description: "Mercado",
    accountId: ID1,
    destinationAccountId: null,
    categoryId: ID2,
    debtId: null,
    principalAmount: null,
    interestAmount: null,
    isAdjustment: false,
    sourceMonth: null,
    ...overrides,
  };
}

test("movimiento de gasto válido y ajuste de mes cerrado", () => {
  assert.equal(financeMovementFormSchema.safeParse(movement()).success, true);
  const adjustment = financeMovementFormSchema.safeParse(
    movement({ isAdjustment: true, sourceMonth: "2026-11-01" }),
  );
  assert.equal(adjustment.success, true);
  const noSource = financeMovementFormSchema.safeParse(
    movement({ isAdjustment: true }),
  );
  assert.equal(noSource.success, false);
  const notPrevious = financeMovementFormSchema.safeParse(
    movement({ isAdjustment: true, sourceMonth: "2026-12-01" }),
  );
  assert.equal(notPrevious.success, false);
  assert.equal(
    financeMovementFormSchema.safeParse(movement({ categoryId: null })).success,
    false,
  );
  assert.equal(
    financeMovementFormSchema.safeParse(movement({ occurredOn: "2027-01-02" })).success,
    false,
  );
});

test("movimiento de ingreso, transferencia y pago de deuda", () => {
  assert.equal(
    financeMovementFormSchema.safeParse(
      movement({
        kind: "ingreso",
        categoryId: null,
        destinationAccountId: null,
      }),
    ).success,
    true,
  );
  assert.equal(
    financeMovementFormSchema.safeParse(
      movement({ kind: "ingreso", categoryId: ID2 }),
    ).success,
    false,
  );
  assert.equal(
    financeMovementFormSchema.safeParse(
      movement({
        kind: "transferencia",
        categoryId: null,
        destinationAccountId: ID2,
      }),
    ).success,
    true,
  );
  assert.equal(
    financeMovementFormSchema.safeParse(
      movement({
        kind: "transferencia",
        categoryId: null,
        destinationAccountId: ID1,
      }),
    ).success,
    false,
  );

  const payment = movement({
    kind: "pago_deuda",
    amount: 120000,
    principalAmount: 100000,
    interestAmount: 20000,
    debtId: ID3,
    categoryId: ID2,
  });
  assert.equal(financeMovementFormSchema.safeParse(payment).success, true);
  assert.equal(
    financeMovementFormSchema.safeParse({ ...payment, categoryId: null }).success,
    false,
  );
  assert.equal(
    financeMovementFormSchema.safeParse({
      ...payment,
      amount: 100000,
      interestAmount: 0,
      categoryId: ID2,
    }).success,
    true,
  );
  const zeroInterestNoCategory = financeMovementFormSchema.safeParse({
    ...payment,
    amount: 100000,
    interestAmount: 0,
    categoryId: null,
  });
  assert.equal(zeroInterestNoCategory.success, false);
  assert.equal(
    financeMovementFormSchema.safeParse({ ...payment, amount: 130000 }).success,
    false,
  );
  assert.equal(
    financeMovementFormSchema.safeParse({ ...payment, debtId: null }).success,
    false,
  );
  assert.equal(
    financeMovementFormSchema.safeParse({ ...payment, principalAmount: -1 }).success,
    false,
  );
});

test("cierre: fecha dentro del mes y no futura", () => {
  const schema = createFinanceCloseMonthSchema("2026-12-24");
  assert.equal(
    schema.safeParse({ monthStart: "2026-12-01", closeDate: "2026-12-24" }).success,
    true,
  );
  assert.equal(
    schema.safeParse({ monthStart: "2026-12-01", closeDate: "2026-12-25" }).success,
    false,
  );
  assert.equal(
    schema.safeParse({ monthStart: "2026-12-01", closeDate: "2027-01-01" }).success,
    false,
  );
  assert.equal(
    schema.safeParse({ monthStart: "2026-13-01", closeDate: "2026-12-01" }).success,
    false,
  );
});
