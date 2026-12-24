import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateUsagePercent,
  formatCop,
  isValidFinanceAmount,
  MAX_FINANCE_AMOUNT,
  parseCopInput,
  sumAmounts,
} from "./money.ts";

test("valida montos enteros COP en rango", () => {
  assert.equal(isValidFinanceAmount(0), true);
  assert.equal(isValidFinanceAmount(0, { allowZero: false }), false);
  assert.equal(isValidFinanceAmount(1, { allowZero: false }), true);
  assert.equal(isValidFinanceAmount(MAX_FINANCE_AMOUNT), true);
  assert.equal(isValidFinanceAmount(MAX_FINANCE_AMOUNT + 1), false);
  assert.equal(isValidFinanceAmount(-1), false);
  assert.equal(isValidFinanceAmount(10.5), false);
  assert.equal(isValidFinanceAmount(Number.NaN), false);
});

test("formatea pesos colombianos sin decimales", () => {
  assert.equal(formatCop(0), "$ 0");
  assert.equal(formatCop(1250000), "$ 1.250.000");
  assert.equal(formatCop(500), "$ 500");
  assert.equal(formatCop(999999999999), "$ 999.999.999.999");
  assert.equal(formatCop(-50000), "-$ 50.000");
});

test("parsea entradas con o sin puntos de miles", () => {
  assert.equal(parseCopInput("350000"), 350000);
  assert.equal(parseCopInput("350.000"), 350000);
  assert.equal(parseCopInput(" 1.250.000 "), 1250000);
  assert.equal(parseCopInput(1234), 1234);
  assert.equal(parseCopInput(""), null);
  assert.equal(parseCopInput("12,5"), null);
  assert.equal(parseCopInput("1.5"), null);
  assert.equal(parseCopInput("-100"), null);
  assert.equal(parseCopInput("999.999.999.999"), 999999999999);
  assert.equal(parseCopInput("1.000.000.000.000"), null);
});

test("calcula porcentaje entero y suma montos", () => {
  assert.equal(calculateUsagePercent(79, 100), 79);
  assert.equal(calculateUsagePercent(80, 100), 80);
  assert.equal(calculateUsagePercent(99, 100), 99);
  assert.equal(calculateUsagePercent(100, 100), 100);
  assert.equal(calculateUsagePercent(120, 100), 120);
  assert.equal(calculateUsagePercent(10, 0), 100);
  assert.equal(calculateUsagePercent(0, 0), null);
  assert.equal(sumAmounts([100, 200, 300]), 600);
});
