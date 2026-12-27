import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  mapScheduleGuardFailure,
  mapScheduleRpcError,
} from "./action-errors.ts";
import { SCHEDULE_ERROR_MESSAGES, SCHEDULE_FALLBACK_ERROR } from "./errors.ts";

describe("mapScheduleGuardFailure", () => {
  it("traduce sesión con cambio de contraseña pendiente", () => {
    const result = mapScheduleGuardFailure("pending");
    assert.equal(result.code, "pending");
    assert.match(result.message, /contraseña/i);
  });

  it("traduce falta de permisos sin detalles internos", () => {
    const result = mapScheduleGuardFailure("forbidden");
    assert.equal(result.code, "forbidden");
    assert.equal(result.message, SCHEDULE_ERROR_MESSAGES.schedule_forbidden);
  });

  it("traduce error técnico o de red con mensaje genérico seguro", () => {
    const result = mapScheduleGuardFailure("error");
    assert.equal(result.code, "server");
    assert.equal(result.message, SCHEDULE_FALLBACK_ERROR);
  });
});

describe("mapScheduleRpcError", () => {
  it("mapea códigos de validación al campo correspondiente", () => {
    const titleErr = mapScheduleRpcError({
      code: "P0001",
      message: "schedule_title_invalid",
    });
    assert.equal(titleErr.code, "validation");
    assert.equal(
      titleErr.fieldErrors.title,
      SCHEDULE_ERROR_MESSAGES.schedule_title_invalid,
    );

    const assigneeErr = mapScheduleRpcError({
      code: "P0001",
      message: "schedule_no_assignees",
    });
    assert.equal(assigneeErr.code, "validation");
    assert.equal(
      assigneeErr.fieldErrors.assigneeIds,
      SCHEDULE_ERROR_MESSAGES.schedule_no_assignees,
    );

    const weekdayErr = mapScheduleRpcError({
      code: "P0001",
      message: "schedule_weekday_invalid",
    });
    assert.equal(weekdayErr.code, "validation");
    assert.equal(
      weekdayErr.fieldErrors.weekdays,
      SCHEDULE_ERROR_MESSAGES.schedule_weekday_invalid,
    );

    const endRangeErr = mapScheduleRpcError({
      code: "P0001",
      message: "schedule_end_time_range",
    });
    assert.equal(endRangeErr.code, "validation");
    assert.equal(
      endRangeErr.fieldErrors.endTime,
      SCHEDULE_ERROR_MESSAGES.schedule_end_time_range,
    );

    const studyManagedErr = mapScheduleRpcError({
      code: "P0001",
      message: "schedule_study_managed",
    });
    assert.equal(studyManagedErr.code, "conflict");
    assert.equal(
      studyManagedErr.message,
      SCHEDULE_ERROR_MESSAGES.schedule_study_managed,
    );
  });

  it("mapea bloqueo de cambio de tipo y colisión de fecha como conflicto con campo", () => {
    const typeLocked = mapScheduleRpcError({
      code: "P0001",
      message: "schedule_type_locked",
    });
    assert.equal(typeLocked.code, "conflict");
    assert.equal(
      typeLocked.fieldErrors.kind,
      SCHEDULE_ERROR_MESSAGES.schedule_type_locked,
    );

    const duplicateDate = mapScheduleRpcError({
      code: "P0001",
      message: "schedule_duplicate_date",
    });
    assert.equal(duplicateDate.code, "conflict");
    assert.equal(
      duplicateDate.fieldErrors.scheduledDate,
      SCHEDULE_ERROR_MESSAGES.schedule_duplicate_date,
    );
  });

  it("mapea permiso denegado de RPC o Postgres 42501 a forbidden", () => {
    const rpcForbidden = mapScheduleRpcError({
      code: "P0001",
      message: "schedule_forbidden",
    });
    assert.equal(rpcForbidden.code, "forbidden");
    assert.equal(
      rpcForbidden.message,
      SCHEDULE_ERROR_MESSAGES.schedule_forbidden,
    );

    const pgForbidden = mapScheduleRpcError({
      code: "42501",
      message: "permission denied for function schedule_create_activity",
    });
    assert.equal(pgForbidden.code, "forbidden");
    assert.equal(
      pgForbidden.message,
      SCHEDULE_ERROR_MESSAGES.schedule_forbidden,
    );
  });

  it("mapea entidades inexistentes a not_found", () => {
    const missing = mapScheduleRpcError({
      code: "P0001",
      message: "schedule_occurrence_not_found",
    });
    assert.equal(missing.code, "not_found");
    assert.equal(
      missing.message,
      SCHEDULE_ERROR_MESSAGES.schedule_occurrence_not_found,
    );
  });

  it("oculta errores crudos desconocidos detrás del mensaje seguro", () => {
    const unknown = mapScheduleRpcError({
      code: "XX000",
      message: "internal postgres stack trace secret",
    });
    assert.equal(unknown.code, "server");
    assert.equal(unknown.message, SCHEDULE_FALLBACK_ERROR);
    assert.deepEqual(unknown.fieldErrors, {});
  });
});
