import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addDaysIso,
  computeDurationMinutesFromRange,
  daysBetweenIso,
  deriveEndTimeInputValue,
  eachDateIso,
  formatDateLong,
  formatDateShort,
  formatDayMonth,
  formatTimeLabel,
  formatTimeRangeLabel,
  formatWeekNumberLabel,
  formatWeekRange,
  getBogotaTodayIso,
  getCurrentSemesterKey,
  getIsoWeekday,
  getIsoWeekInfo,
  getMondayOfWeekIso,
  getNextWeekIso,
  getPreviousWeekIso,
  getSemesterForWeek,
  getSemesterFromDate,
  getSemesterLabel,
  getSemesterRange,
  getSemesterWeeks,
  getSemesterWeeksRecentFirst,
  getTimeInputLabel,
  getWeekDays,
  getWeekEndIso,
  isMondayIso,
  isValidIsoDate,
  isValidSemesterKey,
  minutesToTimeInputValue,
  normalizeSemesterParam,
  normalizeWeekParam,
  parseIsoDate,
  parseSemesterKey,
  toIsoDate,
  toTimeInputValue,
} from "./dates.ts";

describe("fechas ISO y aritmética UTC", () => {
  it("valida fechas reales y rechaza imposibles o mal formadas", () => {
    assert.equal(isValidIsoDate("2026-12-24"), true);
    assert.equal(isValidIsoDate("2024-02-29"), true);
    assert.equal(isValidIsoDate("2026-02-29"), false);
    assert.equal(isValidIsoDate("2026-13-01"), false);
    assert.equal(isValidIsoDate("24-12-2026"), false);
    assert.equal(parseIsoDate("2026-02-30"), null);
  });

  it("suma días cruzando mes y año", () => {
    assert.equal(addDaysIso("2026-12-31", 1), "2027-01-01");
    assert.equal(addDaysIso("2026-03-01", -1), "2026-02-28");
    assert.equal(addDaysIso("2027-01-01", -1), "2026-12-31");
    assert.equal(toIsoDate(new Date(Date.UTC(2026, 11, 24))), "2026-12-24");
  });

  it("calcula el día ISO con lunes 1 y domingo 7", () => {
    assert.equal(getIsoWeekday("2026-12-21"), 1);
    assert.equal(getIsoWeekday("2026-12-24"), 4);
    assert.equal(getIsoWeekday("2026-12-27"), 7);
  });

  it("encuentra el lunes y los 7 días de la semana", () => {
    assert.equal(getMondayOfWeekIso("2026-12-24"), "2026-12-21");
    assert.equal(getMondayOfWeekIso("2027-01-01"), "2026-12-28");
    assert.equal(getWeekEndIso("2026-12-28"), "2027-01-03");
    assert.equal(isMondayIso("2026-12-21"), true);
    assert.equal(isMondayIso("2026-12-22"), false);
    assert.equal(isMondayIso("2026-02-30"), false);
    assert.deepEqual(getWeekDays("2026-12-21"), [
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
    assert.equal(getPreviousWeekIso("2026-12-21"), "2026-12-14");
    assert.equal(getNextWeekIso("2026-12-21"), "2026-12-28");
    assert.throws(() => getWeekDays("2026-12-22"));
  });

  it("calcula el número de semana ISO para etiquetas Sxx", () => {
    assert.deepEqual(getIsoWeekInfo("2026-01-01"), { year: 2026, week: 1 });
    assert.equal(formatWeekNumberLabel("2026-01-05"), "S02");
    assert.equal(formatWeekNumberLabel("2026-06-29"), "S27");
    assert.equal(formatWeekNumberLabel("2026-12-28"), "S53");
  });

  it("cuenta días y enumera rangos", () => {
    assert.equal(daysBetweenIso("2026-12-21", "2026-12-27"), 6);
    assert.equal(daysBetweenIso("2026-12-31", "2027-01-01"), 1);
    assert.deepEqual(eachDateIso("2026-12-30", "2027-01-01"), [
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
    ]);
    assert.deepEqual(eachDateIso("2026-12-30", "2026-12-29"), []);
  });
});

describe("semestres y semanas en Bogotá", () => {
  it("asigna semestre por fecha y valida la clave", () => {
    assert.equal(getSemesterFromDate("2026-06-30"), "2026-1");
    assert.equal(getSemesterFromDate("2026-07-01"), "2026-2");
    assert.equal(isValidSemesterKey("2026-1"), true);
    assert.equal(isValidSemesterKey("2026-3"), false);
    assert.equal(isValidSemesterKey("26-1"), false);
    assert.deepEqual(parseSemesterKey("2026-2"), { year: 2026, half: 2 });
    assert.equal(parseSemesterKey("2026-0"), null);
    assert.equal(getSemesterLabel("2026-1"), "Enero–Junio 2026");
    assert.equal(getSemesterLabel("2026-2"), "Julio–Diciembre 2026");
    assert.deepEqual(getSemesterRange("2026-1"), {
      key: "2026-1",
      year: 2026,
      half: 1,
      startIso: "2026-01-01",
      endIso: "2026-06-30",
    });
    assert.equal(getSemesterRange("2026-2").endIso, "2026-12-31");
    assert.throws(() => getSemesterRange("2026-3"));
  });

  it("toma solo las semanas cuyo lunes cae en el semestre", () => {
    const first = getSemesterWeeks("2026-1");
    assert.equal(first.length, 26);
    assert.equal(first[0], "2026-01-05");
    assert.equal(first[first.length - 1], "2026-06-29");
    assert.equal(first.every((monday) => isMondayIso(monday)), true);

    const second = getSemesterWeeks("2026-2");
    assert.equal(second[0], "2026-07-06");
    assert.equal(second[second.length - 1], "2026-12-28");
    assert.equal(second.length, 26);

    const recent = getSemesterWeeksRecentFirst("2026-1");
    assert.equal(recent[0], "2026-06-29");
    assert.equal(recent[recent.length - 1], "2026-01-05");
  });

  it("una semana que cruza semestre o año pertenece al lunes", () => {
    assert.equal(getMondayOfWeekIso("2026-07-01"), "2026-06-29");
    assert.equal(getSemesterForWeek("2026-06-29"), "2026-1");
    assert.equal(getSemesterForWeek("2026-07-06"), "2026-2");
    assert.equal(getSemesterForWeek("2026-12-28"), "2026-2");
    assert.equal(getSemesterFromDate("2027-01-01"), "2027-1");
  });

  it("normaliza parámetros inválidos a la semana/semestre actual", () => {
    const today = "2026-12-24";
    assert.equal(normalizeWeekParam("2026-12-31", today), "2026-12-28");
    assert.equal(normalizeWeekParam("2026-12-24", today), "2026-12-21");
    assert.equal(normalizeWeekParam("no-es-fecha", today), "2026-12-21");
    assert.equal(normalizeWeekParam(null, today), "2026-12-21");
    assert.equal(normalizeSemesterParam("2026-1", today), "2026-1");
    assert.equal(normalizeSemesterParam("2026-9", today), "2026-2");
    assert.equal(normalizeSemesterParam(undefined, today), "2026-2");
    assert.equal(getCurrentSemesterKey("2026-07-01"), "2026-2");
  });

  it("calcula hoy en America/Bogota y no en UTC", () => {
    assert.equal(
      getBogotaTodayIso(new Date("2026-12-24T04:59:59Z")),
      "2026-12-23",
    );
    assert.equal(
      getBogotaTodayIso(new Date("2026-12-24T05:00:00Z")),
      "2026-12-24",
    );
  });
});

describe("formato en español", () => {
  it("formatea fechas cortas, largas y rangos de semana", () => {
    assert.equal(formatDateShort("2026-12-24"), "jue 24 dic");
    assert.equal(
      formatDateLong("2026-12-24"),
      "jueves 24 de diciembre de 2026",
    );
    assert.equal(formatDayMonth("2026-12-24"), "24 dic");
    assert.equal(formatWeekRange("2026-12-21"), "21 dic – 27 dic");
    assert.equal(
      formatWeekRange("2026-12-28"),
      "28 dic 2026 – 3 ene 2027",
    );
  });

  it("muestra horas en 12 horas y normaliza valores de input", () => {
    assert.equal(formatTimeLabel("00:00"), "12:00 a. m.");
    assert.equal(formatTimeLabel("08:05"), "8:05 a. m.");
    assert.equal(formatTimeLabel("12:00"), "12:00 p. m.");
    assert.equal(formatTimeLabel("13:30:00"), "1:30 p. m.");
    assert.equal(formatTimeLabel("25:00"), "");
    assert.equal(formatTimeLabel(null), "");
    assert.equal(toTimeInputValue("08:30:00"), "08:30");
    assert.equal(toTimeInputValue("08:30"), "08:30");
    assert.equal(toTimeInputValue("8:30:00"), "");
    assert.equal(toTimeInputValue(null), "");
    assert.equal(getTimeInputLabel("08:00:00"), "8:00 a. m.");
    assert.equal(getTimeInputLabel(null), "Sin hora");
    assert.equal(minutesToTimeInputValue(510), "08:30");
    assert.equal(minutesToTimeInputValue(1440), "");
    assert.equal(deriveEndTimeInputValue("08:30:00", 150), "11:00");
    assert.equal(deriveEndTimeInputValue("23:30:00", 60), "");
    assert.equal(computeDurationMinutesFromRange("08:30", "11:00"), 150);
    assert.equal(computeDurationMinutesFromRange("11:00", "08:30"), null);
    assert.equal(
      formatTimeRangeLabel("08:30:00", 150),
      "8:30 a. m. – 11:00 a. m.",
    );
    assert.equal(formatTimeRangeLabel("08:30:00", null), "8:30 a. m.");
    assert.equal(formatTimeRangeLabel(null, 60), "Sin hora");
  });
});
