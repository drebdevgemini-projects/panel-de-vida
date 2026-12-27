import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  archiveActivitySchema,
  assignVariableSchema,
  getScheduleFieldErrors,
  isValidUuid,
  moveOccurrenceSchema,
  normalizeTimeForDb,
  scheduleActivityFormSchema,
  setOccurrenceCompletedSchema,
  setOccurrenceSkippedSchema,
} from "./validators.ts";
import { weekdaysToMask } from "./masks.ts";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const ACTIVITY = "33333333-3333-4333-8333-333333333333";
const OCCURRENCE = "44444444-4444-4444-8444-444444444444";

function parseForm(input: Record<string, unknown>) {
  return scheduleActivityFormSchema.safeParse({
    title: "Reunión familiar",
    kind: "fija",
    weekdays: [1],
    scheduledDate: "",
    time: "",
    durationMinutes: "",
    notes: "",
    assigneeIds: [USER_A],
    ...input,
  });
}

describe("normalización de hora y UUID", () => {
  it("normaliza HH:MM a HH:MM:SS y rechaza valores inválidos", () => {
    assert.equal(normalizeTimeForDb("08:30"), "08:30:00");
    assert.equal(normalizeTimeForDb("08:30:15"), "08:30:00");
    assert.equal(normalizeTimeForDb(" 23:59 "), "23:59:00");
    assert.equal(normalizeTimeForDb("24:00"), null);
    assert.equal(normalizeTimeForDb("8:30"), null);
    assert.equal(normalizeTimeForDb(""), null);
    assert.equal(normalizeTimeForDb(null), null);
  });

  it("valida UUID", () => {
    assert.equal(isValidUuid(USER_A), true);
    assert.equal(isValidUuid("no-es-uuid"), false);
  });
});

describe("formulario de actividad (RF-32 y RF-33)", () => {
  it("normaliza una actividad fija completa", () => {
    const result = parseForm({
      title: "  Reunión familiar  ",
      weekdays: ["1", "3"],
      time: "08:30",
      durationMinutes: "30",
      notes: "  Llevar agenda  ",
      assigneeIds: [USER_A, USER_B],
    });
    assert.equal(result.success, true);
    if (!result.success) return;
    assert.deepEqual(result.data, {
      kind: "fija",
      title: "Reunión familiar",
      weekdayMask: weekdaysToMask([1, 3]),
      scheduledDate: null,
      time: "08:30:00",
      durationMinutes: 30,
      notes: "Llevar agenda",
      assigneeIds: [USER_A, USER_B],
    });
  });

  it("acepta opcionales vacíos y duración numérica", () => {
    const minimal = parseForm({ weekdays: [7] });
    assert.equal(minimal.success, true);
    if (minimal.success) {
      assert.equal(minimal.data.weekdayMask, 64);
      assert.equal(minimal.data.time, null);
      assert.equal(minimal.data.durationMinutes, null);
      assert.equal(minimal.data.notes, null);
      assert.equal(minimal.data.scheduledDate, null);
    }

    const numeric = parseForm({
      weekdays: [2],
      time: "09:00",
      durationMinutes: 150,
      notes: "   ",
    });
    assert.equal(numeric.success, true);
    if (numeric.success) {
      assert.equal(numeric.data.durationMinutes, 150);
      assert.equal(numeric.data.notes, null);
    }

    const withEndTime = parseForm({
      weekdays: [4],
      time: "08:30",
      endTime: "11:15",
    });
    assert.equal(withEndTime.success, true);
    if (withEndTime.success) {
      assert.equal(withEndTime.data.time, "08:30:00");
      assert.equal(withEndTime.data.durationMinutes, 165);
    }
  });

  it("normaliza una variable con fecha y sin fecha", () => {
    const dated = parseForm({
      kind: "variable",
      weekdays: [],
      scheduledDate: "2026-12-31",
      time: "18:00",
    });
    assert.equal(dated.success, true);
    if (dated.success) {
      assert.equal(dated.data.kind, "variable");
      assert.equal(dated.data.weekdayMask, null);
      assert.equal(dated.data.scheduledDate, "2026-12-31");
      assert.equal(dated.data.time, "18:00:00");
    }

    const undated = parseForm({
      kind: "variable",
      weekdays: [],
      scheduledDate: "",
    });
    assert.equal(undated.success, true);
    if (undated.success) {
      assert.equal(undated.data.scheduledDate, null);
      assert.equal(undated.data.weekdayMask, null);
    }
  });

  it("rechaza título vacío o demasiado largo", () => {
    const empty = parseForm({ title: "   " });
    assert.equal(empty.success, false);
    if (!empty.success) {
      assert.equal(
        getScheduleFieldErrors(empty.error).title,
        "Escribe un título para la actividad.",
      );
    }
    const long = parseForm({ title: "a".repeat(121) });
    assert.equal(long.success, false);
    if (!long.success) {
      assert.equal(
        getScheduleFieldErrors(long.error).title,
        "El título no puede superar 120 caracteres.",
      );
    }
  });

  it("valida tipo, días y fecha según el tipo", () => {
    const noKind = parseForm({ kind: "otro" });
    assert.equal(noKind.success, false);
    if (!noKind.success) {
      assert.equal(
        getScheduleFieldErrors(noKind.error).kind,
        "Elige el tipo de actividad (Fija o Variable).",
      );
    }

    const noDays = parseForm({ weekdays: [] });
    assert.equal(noDays.success, false);
    if (!noDays.success) {
      assert.equal(
        getScheduleFieldErrors(noDays.error).weekdays,
        "Elige al menos un día de la semana.",
      );
    }

    const fixedWithDate = parseForm({ scheduledDate: "2026-12-31" });
    assert.equal(fixedWithDate.success, false);
    if (!fixedWithDate.success) {
      assert.equal(
        getScheduleFieldErrors(fixedWithDate.error).scheduledDate,
        "Una actividad fija no lleva una fecha única.",
      );
    }

    const variableWithDays = parseForm({
      kind: "variable",
      weekdays: [1],
    });
    assert.equal(variableWithDays.success, false);
    if (!variableWithDays.success) {
      assert.equal(
        getScheduleFieldErrors(variableWithDays.error).weekdays,
        "Una actividad variable no repite días de la semana.",
      );
    }

    const duplicated = parseForm({ weekdays: [1, "1"] });
    assert.equal(duplicated.success, false);
    if (!duplicated.success) {
      assert.equal(
        getScheduleFieldErrors(duplicated.error).weekdays,
        "No repitas días de la semana.",
      );
    }

    const invalidDay = parseForm({ weekdays: [8] });
    assert.equal(invalidDay.success, false);

    const invalidDate = parseForm({
      kind: "variable",
      weekdays: [],
      scheduledDate: "2026-02-30",
    });
    assert.equal(invalidDate.success, false);
    if (!invalidDate.success) {
      assert.equal(
        getScheduleFieldErrors(invalidDate.error).scheduledDate,
        "La fecha no es válida.",
      );
    }

    const leapDate = parseForm({
      kind: "variable",
      weekdays: [],
      scheduledDate: "2024-02-29",
    });
    assert.equal(leapDate.success, true);
  });

  it("rechaza hora de inicio, hora de fin, duración y notas inválidas", () => {
    for (const time of ["25:00", "8:30", "08:60", "abc"]) {
      const result = parseForm({ time });
      assert.equal(result.success, false, `hora ${time}`);
      if (!result.success) {
        assert.equal(
          getScheduleFieldErrors(result.error).time,
          "La hora debe tener el formato HH:MM.",
        );
      }
    }

    for (const endTime of ["25:00", "9:00", "08:60", "abc"]) {
      const result = parseForm({ time: "08:00", endTime });
      assert.equal(result.success, false, `hora fin ${endTime}`);
      if (!result.success) {
        assert.equal(
          getScheduleFieldErrors(result.error).endTime,
          "La hora de fin debe tener el formato HH:MM.",
        );
      }
    }

    const endWithoutStart = parseForm({ time: "", endTime: "10:00" });
    assert.equal(endWithoutStart.success, false);
    if (!endWithoutStart.success) {
      assert.equal(
        getScheduleFieldErrors(endWithoutStart.error).endTime,
        "Indica primero la hora de inicio.",
      );
    }

    for (const endTime of ["08:00", "07:59"]) {
      const result = parseForm({ time: "08:00", endTime });
      assert.equal(result.success, false, `rango inválido ${endTime}`);
      if (!result.success) {
        assert.equal(
          getScheduleFieldErrors(result.error).endTime,
          "La hora de fin debe ser posterior a la hora de inicio.",
        );
      }
    }

    for (const duration of [15, 45, 90, 180, "120"]) {
      assert.equal(
        parseForm({ time: "08:00", durationMinutes: duration }).success,
        true,
      );
    }

    assert.equal(
      parseForm({ time: "23:00", durationMinutes: 90 }).success,
      false,
    );

    const longNotes = parseForm({ notes: "n".repeat(2001) });
    assert.equal(longNotes.success, false);
    if (!longNotes.success) {
      assert.equal(
        getScheduleFieldErrors(longNotes.error).notes,
        "Las notas no pueden superar 2000 caracteres.",
      );
    }
    assert.equal(parseForm({ notes: "n".repeat(2000) }).success, true);
  });

  it("exige uno o más responsables únicos y válidos", () => {
    const none = parseForm({ assigneeIds: [] });
    assert.equal(none.success, false);
    if (!none.success) {
      assert.equal(
        getScheduleFieldErrors(none.error).assigneeIds,
        "Elige al menos un responsable.",
      );
    }

    const missing = parseForm({ assigneeIds: undefined });
    assert.equal(missing.success, false);

    const duplicated = parseForm({ assigneeIds: [USER_A, USER_A] });
    assert.equal(duplicated.success, false);
    if (!duplicated.success) {
      assert.equal(
        getScheduleFieldErrors(duplicated.error).assigneeIds,
        "Un responsable no puede repetirse.",
      );
    }

    const invalid = parseForm({ assigneeIds: ["no-es-uuid"] });
    assert.equal(invalid.success, false);
    if (!invalid.success) {
      assert.equal(
        getScheduleFieldErrors(invalid.error).assigneeIds,
        "Uno de los responsables no es válido.",
      );
    }
  });
});

describe("esquemas de acciones de ocurrencia", () => {
  it("normaliza banderas de completar y saltar", () => {
    assert.deepEqual(
      setOccurrenceCompletedSchema.parse({
        occurrenceId: OCCURRENCE,
        completed: "true",
      }),
      { occurrenceId: OCCURRENCE, completed: true },
    );
    assert.equal(
      setOccurrenceCompletedSchema.parse({
        occurrenceId: OCCURRENCE,
        completed: "false",
      }).completed,
      false,
    );
    assert.equal(
      setOccurrenceCompletedSchema.parse({
        occurrenceId: OCCURRENCE,
        completed: true,
      }).completed,
      true,
    );
    assert.equal(
      setOccurrenceCompletedSchema.safeParse({
        occurrenceId: OCCURRENCE,
        completed: "quizá",
      }).success,
      false,
    );
    assert.equal(
      setOccurrenceCompletedSchema.safeParse({
        occurrenceId: "mal",
        completed: true,
      }).success,
      false,
    );

    assert.equal(
      setOccurrenceSkippedSchema.parse({
        occurrenceId: OCCURRENCE,
        skipped: "1",
      }).skipped,
      true,
    );
    assert.equal(
      setOccurrenceSkippedSchema.parse({
        occurrenceId: OCCURRENCE,
        skipped: "0",
      }).skipped,
      false,
    );
  });

  it("valida reprogramar, asignar variable y archivar", () => {
    assert.deepEqual(
      moveOccurrenceSchema.parse({
        occurrenceId: OCCURRENCE,
        newDate: "2026-12-31",
      }),
      { occurrenceId: OCCURRENCE, newDate: "2026-12-31" },
    );
    assert.equal(
      moveOccurrenceSchema.safeParse({
        occurrenceId: OCCURRENCE,
        newDate: "31/12/2026",
      }).success,
      false,
    );
    assert.equal(
      moveOccurrenceSchema.safeParse({
        occurrenceId: OCCURRENCE,
        newDate: "2026-02-30",
      }).success,
      false,
    );

    assert.deepEqual(
      assignVariableSchema.parse({ activityId: ACTIVITY, date: "2026-12-30" }),
      { activityId: ACTIVITY, date: "2026-12-30" },
    );
    assert.equal(
      assignVariableSchema.safeParse({ activityId: "x", date: "2026-12-30" })
        .success,
      false,
    );

    assert.deepEqual(archiveActivitySchema.parse({ activityId: ACTIVITY }), {
      activityId: ACTIVITY,
    });
    assert.equal(
      archiveActivitySchema.safeParse({ activityId: "x" }).success,
      false,
    );
  });
});
