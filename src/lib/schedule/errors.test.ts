import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  SCHEDULE_ERROR_MESSAGES,
  SCHEDULE_FALLBACK_ERROR,
  getScheduleErrorCode,
  isScheduleErrorCode,
  translateScheduleError,
} from "./errors.ts";

describe("errores de Horario en español", () => {
  it("traduce cada código estable a un mensaje distinto del código", () => {
    for (const [code, message] of Object.entries(SCHEDULE_ERROR_MESSAGES)) {
      assert.ok(message.length > 0, code);
      assert.notEqual(message, code, code);
      assert.equal(getScheduleErrorCode({ message: code }), code);
      assert.equal(translateScheduleError({ message: code }), message);
    }
  });

  it("reconoce errores de Supabase y cadenas con contexto", () => {
    assert.equal(
      translateScheduleError({ code: "P0001", message: "schedule_forbidden" }),
      "No tienes permiso para realizar esta acción.",
    );
    assert.equal(
      translateScheduleError({
        code: "P0001",
        message: "schedule_duplicate_date",
        details: null,
        hint: null,
      }),
      "Esa actividad ya tiene una ocurrencia en ese día.",
    );
    assert.equal(
      translateScheduleError("ERROR: schedule_occurrence_closed"),
      "El plazo de 7 días ya venció; la ocurrencia está cerrada.",
    );
    assert.equal(
      translateScheduleError({
        message: "error genérico",
        details: "detalle schedule_type_locked",
      }),
      "No se puede cambiar el tipo porque la actividad ya tiene historial. Crea una actividad nueva.",
    );
  });

  it("usa el mensaje seguro por defecto con errores desconocidos o crudos", () => {
    assert.equal(translateScheduleError(null), SCHEDULE_FALLBACK_ERROR);
    assert.equal(translateScheduleError(undefined), SCHEDULE_FALLBACK_ERROR);
    assert.equal(
      translateScheduleError({ message: "relation does not exist" }),
      SCHEDULE_FALLBACK_ERROR,
    );
    assert.equal(translateScheduleError("otro error"), SCHEDULE_FALLBACK_ERROR);
    assert.equal(getScheduleErrorCode({ message: "desconocido" }), null);
    assert.equal(
      isScheduleErrorCode(
        { message: "schedule_forbidden" },
        "schedule_forbidden",
      ),
      true,
    );
    assert.equal(
      isScheduleErrorCode(
        { message: "schedule_forbidden" },
        "schedule_duplicate_date",
      ),
      false,
    );
  });
});
