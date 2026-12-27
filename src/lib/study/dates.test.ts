import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addDaysIso,
  addMonthsToStart,
  formatBogotaDateFromTimestamp,
  formatDateShort,
  formatMonthLabel,
  formatStudyDateTime,
  formatTimeLabel,
  getBogotaTodayIso,
  getMondaysInMonth,
  getMonthStartFromKey,
  getThursdayIso,
  getWeekEndIso,
  isIsoDateInWeek,
  isValidMonthStart,
  parseIsoDate,
  toTimeInputValue,
} from "./dates.ts";

describe("fechas de Estudio bíblico", () => {
  it("valida fechas ISO reales y rechaza fechas imposibles", () => {
    assert.ok(parseIsoDate("2028-02-29"));
    assert.equal(parseIsoDate("2027-02-29"), null);
    assert.equal(parseIsoDate("2026-13-01"), null);
    assert.equal(parseIsoDate("2026-1-1"), null);
  });

  it("calcula los lunes del mes y asigna la semana al mes de su lunes", () => {
    assert.deepEqual(getMondaysInMonth("2026-03-01"), [
      "2026-03-02",
      "2026-03-09",
      "2026-03-16",
      "2026-03-23",
      "2026-03-30",
    ]);
    assert.deepEqual(getMondaysInMonth("2026-12-01"), [
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
    ]);
  });

  it("suma días, calcula fin de semana y jueves", () => {
    assert.equal(addDaysIso("2026-12-31", 1), "2027-01-01");
    assert.equal(getWeekEndIso("2026-12-28"), "2027-01-03");
    assert.equal(getThursdayIso("2026-12-28"), "2026-12-31");
    assert.ok(isIsoDateInWeek("2027-01-03", "2026-12-28"));
    assert.equal(isIsoDateInWeek("2027-01-04", "2026-12-28"), false);
  });

  it("navega entre meses y rechaza meses inválidos", () => {
    assert.equal(addMonthsToStart("2026-12-01", 1), "2027-01-01");
    assert.equal(getMonthStartFromKey("2026-02"), "2026-02-01");
    assert.equal(getMonthStartFromKey("2026-13"), null);
    assert.equal(isValidMonthStart("2026-12-02"), false);
    assert.equal(isValidMonthStart("1999-12-01"), false);
  });

  it("calcula la fecha local de Bogotá en cruces de medianoche UTC", () => {
    assert.equal(
      getBogotaTodayIso(new Date("2026-12-24T02:30:00.000Z")),
      "2026-12-23",
    );
    assert.equal(
      getBogotaTodayIso(new Date("2026-12-24T05:00:00.000Z")),
      "2026-12-24",
    );
  });

  it("formatea mes, fecha, hora y sello de Bogotá en español", () => {
    assert.equal(formatMonthLabel("2026-12-01"), "Diciembre de 2026");
    assert.equal(formatDateShort("2026-12-24"), "jue 24 dic");
    assert.equal(formatTimeLabel("19:30"), "7:30 p. m.");
    assert.equal(formatTimeLabel("00:05"), "12:05 a. m.");
    assert.equal(formatTimeLabel("12:00"), "12:00 p. m.");
    assert.equal(toTimeInputValue("19:30:00"), "19:30");
    assert.equal(toTimeInputValue("19:30"), "19:30");
    assert.equal(toTimeInputValue("00:05:00"), "00:05");
    assert.equal(toTimeInputValue(null), "");
    assert.equal(toTimeInputValue("99:99"), "");
    assert.equal(
      formatStudyDateTime("2026-12-24", "19:30"),
      "jue 24 dic · 7:30 p. m.",
    );
    assert.equal(
      formatStudyDateTime("2026-12-24", "19:30", "21:00"),
      "jue 24 dic · 7:30 p. m. – 9:00 p. m.",
    );
    assert.equal(
      formatBogotaDateFromTimestamp("2026-12-24T02:30:00.000Z"),
      "mié 23 dic",
    );
  });
});
