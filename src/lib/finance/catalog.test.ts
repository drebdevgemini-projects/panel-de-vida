import assert from "node:assert/strict";
import test from "node:test";

import {
  canArchiveCategory,
  canEditCategory,
  getMovementStatusLabel,
  isAhorroCategory,
  isExpenseCategory,
  isReservedCategory,
  RESERVED_CATEGORY_IDS,
  sortCategories,
} from "./catalog.ts";

const imprevistos = {
  id: RESERVED_CATEGORY_IDS.imprevistos,
  name: "Imprevistos",
  is_expense: true,
  system_key: "imprevistos" as const,
  archived_at: null,
};
const ahorro = {
  id: RESERVED_CATEGORY_IDS.ahorro,
  name: "Ahorro",
  is_expense: false,
  system_key: "ahorro" as const,
  archived_at: null,
};
const transporte = {
  id: "1",
  name: "Transporte",
  is_expense: true,
  system_key: null,
  archived_at: null,
};
const ocio = {
  id: "2",
  name: "Ocio",
  is_expense: true,
  system_key: null,
  archived_at: "2026-11-01T00:00:00Z",
};

test("reservadas no se editan/archivan y Ahorro no es gasto", () => {
  assert.equal(isReservedCategory(imprevistos), true);
  assert.equal(isReservedCategory(ahorro), true);
  assert.equal(isReservedCategory(transporte), false);
  assert.equal(canEditCategory(imprevistos), false);
  assert.equal(canArchiveCategory(ahorro), false);
  assert.equal(canEditCategory(transporte), true);
  assert.equal(canArchiveCategory(ocio), false);
  assert.equal(isExpenseCategory(imprevistos), true);
  assert.equal(isExpenseCategory(ahorro), false);
  assert.equal(isAhorroCategory(ahorro), true);
  assert.equal(isExpenseCategory(ocio), true);
});

test("orden: reservadas primero, variables activas, archivadas al final", () => {
  const sorted = sortCategories([ocio, transporte, ahorro, imprevistos]);
  assert.deepEqual(
    sorted.map((category) => category.name),
    ["Imprevistos", "Ahorro", "Transporte", "Ocio"],
  );
});

test("etiqueta de estado de movimiento", () => {
  assert.equal(getMovementStatusLabel({ voided_at: null }), "Activo");
  assert.equal(getMovementStatusLabel({ voided_at: "2026-12-03" }), "Anulado");
  assert.equal(
    getMovementStatusLabel({ voided_at: null, pending: true }),
    "Pendiente de sincronizar",
  );
});
