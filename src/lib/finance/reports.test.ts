import assert from "node:assert/strict";
import test from "node:test";

import {
  buildFinanceReportText,
  formatFinanceReportFilename,
} from "./reports.ts";

test("nombre de archivo del reporte", () => {
  assert.equal(formatFinanceReportFilename("2026-12-01"), "finanzas-2026-12.txt");
  assert.equal(formatFinanceReportFilename("2026-12"), "finanzas-2026-12.txt");
  assert.equal(formatFinanceReportFilename("invalido"), "finanzas.txt");
});

test("reporte de texto incluye todas las secciones en español", () => {
  const text = buildFinanceReportText({
    monthLabel: "Diciembre de 2026",
    monthStatusLabel: "Mes abierto",
    summary: {
      incomeTotal: 800000,
      expenseTotal: 470000,
      availableTotal: 450000,
      availableBalance: -20000,
      savingsAccumulated: 50000,
      netWorth: 1130000,
    },
    categories: [
      {
        name: "Transporte",
        available: 350000,
        spent: 300000,
        surplus: 50000,
        excess: 0,
      },
      { name: "Imprevistos", available: 100000, spent: 170000, excess: 70000 },
    ],
    accounts: [
      { name: "Cuenta principal", kindLabel: "Cuenta", balance: 1230000 },
      { name: "Ahorro meta", kindLabel: "Ahorro", balance: 25000, archived: true },
    ],
    debts: [
      {
        name: "Crédito",
        initialAmount: 200000,
        remaining: 100000,
        installmentAmount: 50000,
        dueDate: "2026-12-31",
        statusLabel: "Pendiente",
      },
    ],
    history: [
      {
        monthLabel: "Noviembre de 2026",
        closedOnLabel: "30 de noviembre de 2026",
        incomeTotal: 700000,
        expenseTotal: 500000,
        surplusTotal: 200000,
        netWorth: 1000000,
        closedByName: "David",
      },
    ],
  });

  assert.match(text, /Panel de vida familiar — Finanzas del hogar/);
  assert.match(text, /Mes: Diciembre de 2026 \(Mes abierto\)/);
  assert.match(text, /Ingresos: \$ 800\.000/);
  assert.match(text, /Gastos: \$ 470\.000/);
  assert.match(text, /Saldo disponible: -\$ 20\.000/);
  assert.match(text, /Patrimonio neto: \$ 1\.130\.000/);
  assert.match(text, /- Transporte: disponible \$ 350\.000 \| gastado \$ 300\.000 \| sobrante \$ 50\.000 \| exceso \$ 0/);
  assert.match(text, /- Ahorro meta \(Ahorro \(archivada\)\): \$ 25\.000/);
  assert.match(text, /Crédito: saldo pendiente \$ 100\.000 .* cuota \$ 50\.000 \| vence 31 de diciembre de 2026 \| Pendiente/);
  assert.match(text, /Noviembre de 2026: cerrado el 30 de noviembre de 2026 por David/);
});

test("reporte vacío muestra estados sin datos", () => {
  const text = buildFinanceReportText({
    monthLabel: "Enero de 2027",
    monthStatusLabel: "Mes abierto",
    summary: {
      incomeTotal: 0,
      expenseTotal: 0,
      availableTotal: 0,
      availableBalance: 0,
      savingsAccumulated: 0,
      netWorth: 0,
    },
    categories: [],
    accounts: [],
    debts: [],
    history: [],
  });
  assert.match(text, /Sin categorías registradas/);
  assert.match(text, /Sin cuentas registradas/);
  assert.match(text, /Sin deudas registradas/);
  assert.match(text, /Sin meses cerrados/);
  assert.match(text, /\n$/);
});
