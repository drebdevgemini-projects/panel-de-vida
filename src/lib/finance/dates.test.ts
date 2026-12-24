import assert from "node:assert/strict";
import test from "node:test";

import {
  addMonthsToStart,
  formatMonthLabel,
  getBogotaCurrentMonthStart,
  getBogotaTodayIso,
  getMonthEndIso,
  getMonthKeyFromStart,
  getMonthStartFromKey,
  getNextMonthStart,
  getPreviousMonthStart,
  isIsoDateInMonth,
  isValidCloseDate,
  isValidIsoDate,
  isValidMonthStart,
} from "./dates.ts";

test("valida fechas ISO y meses desde el día 1", () => {
  assert.equal(isValidIsoDate("2026-12-24"), true);
  assert.equal(isValidIsoDate("2026-02-29"), false);
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidMonthStart("2026-12-01"), true);
  assert.equal(isValidMonthStart("2026-12-02"), false);
  assert.equal(isValidMonthStart("1999-01-01"), false);
  assert.equal(getMonthStartFromKey("2026-12"), "2026-12-01");
  assert.equal(getMonthStartFromKey("2026-13"), null);
  assert.equal(getMonthKeyFromStart("2026-12-01"), "2026-12");
});

test("suma meses en límites de año", () => {
  assert.equal(addMonthsToStart("2026-12-01", 1), "2027-01-01");
  assert.equal(addMonthsToStart("2027-01-01", -1), "2026-12-01");
  assert.equal(getNextMonthStart("2026-01-01"), "2026-02-01");
  assert.equal(getPreviousMonthStart("2026-01-01"), "2025-12-01");
  assert.equal(getMonthEndIso("2024-02-01"), "2024-02-29");
  assert.equal(getMonthEndIso("2026-12-01"), "2026-12-31");
});

test("formato de mes en español", () => {
  assert.equal(formatMonthLabel("2026-12-01"), "Diciembre de 2026");
  assert.equal(formatMonthLabel("2027-01-01"), "Enero de 2027");
  assert.equal(formatMonthLabel("invalido"), "");
});

test("hoy y mes actual en America/Bogota", () => {
  const utcLate = new Date("2026-12-25T02:30:00.000Z");
  assert.equal(getBogotaTodayIso(utcLate), "2026-12-24");
  assert.equal(getBogotaCurrentMonthStart(utcLate), "2026-12-01");
  const yearBoundary = new Date("2027-01-01T03:00:00.000Z");
  assert.equal(getBogotaTodayIso(yearBoundary), "2026-12-31");
  assert.equal(getBogotaCurrentMonthStart(yearBoundary), "2026-12-01");
});

test("fecha dentro del mes y fecha de cierre válida", () => {
  assert.equal(isIsoDateInMonth("2026-12-01", "2026-12-01"), true);
  assert.equal(isIsoDateInMonth("2026-12-31", "2026-12-01"), true);
  assert.equal(isIsoDateInMonth("2027-01-01", "2026-12-01"), false);
  assert.equal(isIsoDateInMonth("2026-11-30", "2026-12-01"), false);

  assert.equal(isValidCloseDate("2026-12-01", "2026-12-24", "2026-12-24"), true);
  assert.equal(isValidCloseDate("2026-12-01", "2026-12-30", "2026-12-24"), false);
  assert.equal(isValidCloseDate("2026-12-01", "2026-11-30", "2026-12-24"), false);
  assert.equal(isValidCloseDate("2026-12-01", "2027-01-01", "2027-01-01"), false);
});
