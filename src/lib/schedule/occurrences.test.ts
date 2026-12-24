import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  canChangeActivityKind,
  canMarkDone,
  canMoveOccurrence,
  canSkipOccurrence,
  canUnmarkDone,
  canUnskipOccurrence,
  getEffectiveFixedEditDate,
  getGraceEndIso,
  getOccurrenceStatus,
  groupOccurrencesByDay,
  isOccurrenceClosed,
  isOccurrenceWithinWindow,
  isVariableActivityLocked,
  sortOccurrencesForDay,
  timeToMinutes,
} from "./occurrences.ts";
import type { OccurrenceStateFields } from "./types.ts";

const TODAY = "2026-12-24"; // jueves

function unmarked(scheduledDate: string): OccurrenceStateFields {
  return { scheduled_date: scheduledDate, completed_at: null, skipped_at: null };
}

function completed(scheduledDate: string): OccurrenceStateFields {
  return {
    scheduled_date: scheduledDate,
    completed_at: "2026-12-24T15:00:00Z",
    skipped_at: null,
  };
}

function skipped(scheduledDate: string): OccurrenceStateFields {
  return {
    scheduled_date: scheduledDate,
    completed_at: null,
    skipped_at: "2026-12-24T15:00:00Z",
  };
}

describe("estado derivado de la ocurrencia (RF-40)", () => {
  it("distingue futura, pendiente y no cumplida en la ventana de 7 días", () => {
    assert.equal(getOccurrenceStatus(unmarked(TODAY), TODAY), "pendiente");
    assert.equal(
      getOccurrenceStatus(unmarked("2026-12-25"), TODAY),
      "futura",
    );
    // Último día completo de gracia: programada el 17, hoy 24.
    assert.equal(
      getOccurrenceStatus(unmarked("2026-12-17"), TODAY),
      "pendiente",
    );
    // Al día siguiente ya venció: programada el 16, hoy 24 > 23.
    assert.equal(
      getOccurrenceStatus(unmarked("2026-12-16"), TODAY),
      "no_cumplida",
    );
  });

  it("las marcas explícitas prevalecen sobre futura", () => {
    assert.equal(
      getOccurrenceStatus(completed("2026-12-20"), TODAY),
      "cumplida",
    );
    assert.equal(
      getOccurrenceStatus(skipped("2026-12-20"), TODAY),
      "saltada",
    );
    assert.equal(
      getOccurrenceStatus(skipped("2026-12-26"), TODAY),
      "saltada",
    );
  });

  it("calcula límites de gracia y cierre exactos", () => {
    assert.equal(getGraceEndIso("2026-12-17"), "2026-12-24");
    assert.equal(isOccurrenceWithinWindow("2026-12-17", TODAY), true);
    assert.equal(isOccurrenceWithinWindow("2026-12-16", TODAY), false);
    assert.equal(isOccurrenceWithinWindow("2026-12-25", TODAY), false);
    assert.equal(isOccurrenceClosed("2026-12-16", TODAY), true);
    assert.equal(isOccurrenceClosed("2026-12-17", TODAY), false);
    assert.equal(isOccurrenceClosed("2026-12-25", TODAY), false);
    assert.throws(() => getOccurrenceStatus(unmarked(TODAY), "2026-02-30"));
  });
});

describe("permisos por ocurrencia", () => {
  const base = {
    todayIso: TODAY,
    isEditor: false,
    isResponsible: false,
    activityArchived: false,
  };

  it("marcar como hecha: editor o lector responsable dentro de la ventana", () => {
    assert.equal(
      canMarkDone({ ...base, occurrence: unmarked(TODAY), isEditor: true }),
      true,
    );
    assert.equal(
      canMarkDone({
        ...base,
        occurrence: unmarked(TODAY),
        isResponsible: true,
      }),
      true,
    );
    assert.equal(
      canMarkDone({ ...base, occurrence: unmarked(TODAY) }),
      false,
    );
    assert.equal(
      canMarkDone({
        ...base,
        occurrence: unmarked(TODAY),
        isEditor: true,
        activityArchived: true,
      }),
      false,
    );
    assert.equal(
      canMarkDone({
        ...base,
        occurrence: unmarked("2026-12-25"),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canMarkDone({
        ...base,
        occurrence: completed(TODAY),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canMarkDone({
        ...base,
        occurrence: skipped(TODAY),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canMarkDone({
        ...base,
        occurrence: unmarked("2026-12-17"),
        isEditor: true,
      }),
      true,
    );
    assert.equal(
      canMarkDone({
        ...base,
        occurrence: unmarked("2026-12-16"),
        isEditor: true,
        isResponsible: true,
      }),
      false,
    );
  });

  it("desmarcar: solo editor dentro de la ventana", () => {
    assert.equal(
      canUnmarkDone({
        ...base,
        occurrence: completed(TODAY),
        isEditor: true,
      }),
      true,
    );
    assert.equal(
      canUnmarkDone({
        ...base,
        occurrence: completed(TODAY),
        isEditor: false,
        isResponsible: true,
      }),
      false,
    );
    assert.equal(
      canUnmarkDone({
        ...base,
        occurrence: unmarked(TODAY),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canUnmarkDone({
        ...base,
        occurrence: completed("2026-12-16"),
        isEditor: true,
      }),
      false,
    );
  });

  it("saltar y deshacer salto: solo editor y sin cerrar", () => {
    assert.equal(
      canSkipOccurrence({
        ...base,
        occurrence: unmarked("2026-12-25"),
        isEditor: true,
      }),
      true,
    );
    assert.equal(
      canSkipOccurrence({
        ...base,
        occurrence: unmarked("2026-12-17"),
        isEditor: true,
      }),
      true,
    );
    assert.equal(
      canSkipOccurrence({
        ...base,
        occurrence: unmarked("2026-12-16"),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canSkipOccurrence({
        ...base,
        occurrence: completed(TODAY),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canSkipOccurrence({
        ...base,
        occurrence: skipped(TODAY),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canSkipOccurrence({
        ...base,
        occurrence: unmarked(TODAY),
        isEditor: false,
        isResponsible: true,
      }),
      false,
    );

    assert.equal(
      canUnskipOccurrence({
        ...base,
        occurrence: skipped("2026-12-17"),
        isEditor: true,
      }),
      true,
    );
    assert.equal(
      canUnskipOccurrence({
        ...base,
        occurrence: skipped("2026-12-25"),
        isEditor: true,
      }),
      true,
    );
    assert.equal(
      canUnskipOccurrence({
        ...base,
        occurrence: skipped("2026-12-16"),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canUnskipOccurrence({
        ...base,
        occurrence: unmarked(TODAY),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canUnskipOccurrence({
        ...base,
        occurrence: skipped(TODAY),
        isEditor: false,
        isResponsible: true,
      }),
      false,
    );
  });

  it("reprogramar: solo editor, no marcada y no cerrada", () => {
    assert.equal(
      canMoveOccurrence({
        ...base,
        occurrence: unmarked("2026-12-17"),
        isEditor: true,
      }),
      true,
    );
    assert.equal(
      canMoveOccurrence({
        ...base,
        occurrence: unmarked("2026-12-25"),
        isEditor: true,
      }),
      true,
    );
    assert.equal(
      canMoveOccurrence({
        ...base,
        occurrence: unmarked("2026-12-16"),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canMoveOccurrence({
        ...base,
        occurrence: completed(TODAY),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canMoveOccurrence({
        ...base,
        occurrence: skipped(TODAY),
        isEditor: true,
      }),
      false,
    );
    assert.equal(
      canMoveOccurrence({
        ...base,
        occurrence: unmarked(TODAY),
        isEditor: false,
        isResponsible: true,
      }),
      false,
    );
  });
});

describe("reglas de edición de actividad (RF-33)", () => {
  it("variable queda bloqueada si está marcada o cerrada", () => {
    assert.equal(isVariableActivityLocked(null, TODAY), false);
    assert.equal(isVariableActivityLocked(unmarked(TODAY), TODAY), false);
    assert.equal(
      isVariableActivityLocked(unmarked("2026-12-25"), TODAY),
      false,
    );
    assert.equal(
      isVariableActivityLocked(unmarked("2026-12-17"), TODAY),
      false,
    );
    assert.equal(
      isVariableActivityLocked(unmarked("2026-12-16"), TODAY),
      true,
    );
    assert.equal(isVariableActivityLocked(completed(TODAY), TODAY), true);
    assert.equal(isVariableActivityLocked(skipped(TODAY), TODAY), true);
  });

  it("cambio de tipo requiere historial vacío y sin marcas", () => {
    const withOriginal = (
      occurrence: ReturnType<typeof unmarked>,
      originalDate: string,
    ) => ({ ...occurrence, original_date: originalDate });

    assert.equal(canChangeActivityKind([], TODAY), true);
    assert.equal(
      canChangeActivityKind([withOriginal(unmarked(TODAY), TODAY)], TODAY),
      true,
    );
    assert.equal(
      canChangeActivityKind(
        [withOriginal(unmarked("2026-12-25"), "2026-12-25")],
        TODAY,
      ),
      true,
    );
    assert.equal(
      canChangeActivityKind(
        [withOriginal(unmarked("2026-12-23"), "2026-12-23")],
        TODAY,
      ),
      false,
    );
    assert.equal(
      canChangeActivityKind(
        [withOriginal(completed("2026-12-25"), "2026-12-25")],
        TODAY,
      ),
      false,
    );
    assert.equal(
      canChangeActivityKind(
        [withOriginal(skipped(TODAY), TODAY)],
        TODAY,
      ),
      false,
    );
  });

  it("edición de fija empieza hoy salvo que hoy ya esté marcada", () => {
    const withOriginal = (
      occurrence: ReturnType<typeof unmarked>,
      originalDate: string,
    ) => ({ ...occurrence, original_date: originalDate });

    assert.equal(
      getEffectiveFixedEditDate({ occurrences: [], todayIso: TODAY }),
      TODAY,
    );
    assert.equal(
      getEffectiveFixedEditDate({
        occurrences: [withOriginal(unmarked(TODAY), TODAY)],
        todayIso: TODAY,
      }),
      TODAY,
    );
    assert.equal(
      getEffectiveFixedEditDate({
        occurrences: [withOriginal(completed(TODAY), TODAY)],
        todayIso: TODAY,
      }),
      "2026-12-25",
    );
    assert.equal(
      getEffectiveFixedEditDate({
        occurrences: [withOriginal(skipped(TODAY), TODAY)],
        todayIso: TODAY,
      }),
      "2026-12-25",
    );
    assert.equal(
      getEffectiveFixedEditDate({
        occurrences: [withOriginal(completed("2026-12-21"), "2026-12-21")],
        todayIso: TODAY,
      }),
      TODAY,
    );
  });
});

describe("agrupación y orden del día", () => {
  it("ordena por hora y deja las actividades sin hora al final", () => {
    const items = [
      { title: "B", time: "09:00" },
      { title: "C", time: null },
      { title: "Z", time: "08:00" },
      { title: "A", time: "08:00" },
      { title: "A", time: null },
    ];
    assert.deepEqual(
      sortOccurrencesForDay(items).map((item) => `${item.title}-${item.time}`),
      ["A-08:00", "Z-08:00", "B-09:00", "A-null", "C-null"],
    );
    assert.equal(timeToMinutes("08:30"), 510);
    assert.equal(timeToMinutes("08:30:00"), 510);
    assert.equal(timeToMinutes(null), null);
    assert.equal(timeToMinutes("25:99"), null);
  });

  it("agrupa en los 7 días de lunes a domingo", () => {
    const occurrences = [
      { scheduled_date: "2026-12-23", time: "10:00", title: "Miércoles" },
      { scheduled_date: "2026-12-21", time: "09:00", title: "B" },
      { scheduled_date: "2026-12-21", time: "08:00", title: "A" },
      { scheduled_date: "2026-12-27", time: null, title: "Domingo" },
    ];
    const days = groupOccurrencesByDay(occurrences, "2026-12-21");
    assert.equal(days.length, 7);
    assert.deepEqual(
      days.map((day) => [day.dateIso, day.weekday]),
      [
        ["2026-12-21", 1],
        ["2026-12-22", 2],
        ["2026-12-23", 3],
        ["2026-12-24", 4],
        ["2026-12-25", 5],
        ["2026-12-26", 6],
        ["2026-12-27", 7],
      ],
    );
    assert.deepEqual(
      days[0].occurrences.map((item) => item.title),
      ["A", "B"],
    );
    assert.deepEqual(
      days[2].occurrences.map((item) => item.title),
      ["Miércoles"],
    );
    assert.equal(days[1].occurrences.length, 0);
    assert.deepEqual(
      days[6].occurrences.map((item) => item.title),
      ["Domingo"],
    );
  });
});
