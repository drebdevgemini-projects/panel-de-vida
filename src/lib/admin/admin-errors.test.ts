import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MENSAJE_DEMASIADOS_INTENTOS } from "../auth/auth-errors.ts";
import {
  mapCreateUserError,
  mapGuardFailure,
  mapResetPasswordError,
  MENSAJE_ADMIN_FIJO,
  MENSAJE_CAMBIO_CLAVE_PENDIENTE,
  MENSAJE_CLAVE_TEMPORAL_DEBIL,
  MENSAJE_CLAVE_TEMPORAL_IGUAL,
  MENSAJE_CORREO_DUPLICADO,
  MENSAJE_ERROR_ADMIN,
  MENSAJE_NO_AUTODESACTIVAR,
  MENSAJE_SIN_CONEXION_ADMIN,
  MENSAJE_SIN_PERMISO_ADMIN,
  MENSAJE_USUARIO_NO_ENCONTRADO,
} from "./admin-errors.ts";
import { getTargetRuleMessage } from "./admin-rules.ts";

describe("mapCreateUserError", () => {
  it("mapea correo duplicado de Auth al campo email", () => {
    const result = mapCreateUserError({
      code: "email_exists",
      status: 422,
      message: "A user with this email address has already been registered",
    });
    assert.equal(result.message, null);
    assert.equal(result.fieldErrors.email, MENSAJE_CORREO_DUPLICADO);
    assert.equal(result.code, "conflict");
  });

  it("mapea el error de mensaje de Auth ya registrado", () => {
    const result = mapCreateUserError(
      new Error("User already registered"),
    );
    assert.equal(result.fieldErrors.email, MENSAJE_CORREO_DUPLICADO);
  });

  it("mapea duplicado de Postgres 23505", () => {
    const result = mapCreateUserError({
      code: "23505",
      message: "duplicate key value violates unique constraint",
    });
    assert.equal(result.fieldErrors.email, MENSAJE_CORREO_DUPLICADO);
  });

  it("mapea contraseña débil al campo temporalPassword", () => {
    const result = mapCreateUserError({
      code: "weak_password",
      status: 422,
      message: "Password should be at least 8 characters",
    });
    assert.equal(result.fieldErrors.temporaryPassword, MENSAJE_CLAVE_TEMPORAL_DEBIL);
    assert.equal(result.code, "validation");
  });

  it("mapea error de red sin exponer el mensaje crudo", () => {
    const result = mapCreateUserError({
      name: "AuthRetryableFetchError",
      status: 0,
      message: "Failed to fetch",
    });
    assert.equal(result.message, MENSAJE_SIN_CONEXION_ADMIN);
    assert.deepEqual(result.fieldErrors, {});
    assert.equal(result.code, "server");
  });

  it("mapea límite de intentos", () => {
    const result = mapCreateUserError({
      code: "over_request_rate_limit",
      status: 429,
      message: "rate limit",
    });
    assert.equal(result.message, MENSAJE_DEMASIADOS_INTENTOS);
  });

  it("cualquier error desconocido devuelve mensaje genérico", () => {
    const result = mapCreateUserError(
      new Error("detalle interno sensible que no debe mostrarse"),
    );
    assert.equal(result.message, MENSAJE_ERROR_ADMIN);
    assert.equal(result.message?.includes("detalle interno"), false);
    assert.equal(result.code, "server");
  });
});

describe("mapResetPasswordError", () => {
  it("mapea usuario no encontrado", () => {
    const result = mapResetPasswordError({
      code: "user_not_found",
      status: 404,
    });
    assert.equal(result.message, MENSAJE_USUARIO_NO_ENCONTRADO);
    assert.equal(result.code, "not_found");
  });

  it("mapea contraseña temporal débil", () => {
    const result = mapResetPasswordError({
      code: "weak_password",
      status: 422,
    });
    assert.equal(
      result.fieldErrors.temporaryPassword,
      MENSAJE_CLAVE_TEMPORAL_DEBIL,
    );
    assert.equal(result.code, "validation");
  });

  it("mapea contraseña igual a la actual", () => {
    const result = mapResetPasswordError({ code: "same_password" });
    assert.equal(
      result.fieldErrors.temporaryPassword,
      MENSAJE_CLAVE_TEMPORAL_IGUAL,
    );
    assert.equal(result.code, "validation");
  });

  it("mapea error de red", () => {
    const result = mapResetPasswordError({
      status: 0,
      message: "fetch failed",
    });
    assert.equal(result.message, MENSAJE_SIN_CONEXION_ADMIN);
  });

  it("cualquier error desconocido devuelve mensaje genérico", () => {
    const result = mapResetPasswordError(new Error("boom interno"));
    assert.equal(result.message, MENSAJE_ERROR_ADMIN);
  });
});

describe("mapGuardFailure", () => {
  it("no-admin o inactivo devuelve permiso denegado", () => {
    assert.deepEqual(mapGuardFailure("forbidden"), {
      message: MENSAJE_SIN_PERMISO_ADMIN,
      code: "forbidden",
    });
  });

  it("cambio de clave pendiente devuelve aviso específico", () => {
    assert.deepEqual(mapGuardFailure("pending"), {
      message: MENSAJE_CAMBIO_CLAVE_PENDIENTE,
      code: "forbidden",
    });
  });

  it("error técnico devuelve mensaje genérico de servidor", () => {
    assert.deepEqual(mapGuardFailure("error"), {
      message: MENSAJE_ERROR_ADMIN,
      code: "server",
    });
  });
});

describe("mensajes de reglas de objetivo", () => {
  it("traduce cada motivo a su mensaje en español", () => {
    assert.equal(getTargetRuleMessage("not_found"), MENSAJE_USUARIO_NO_ENCONTRADO);
    assert.equal(getTargetRuleMessage("admin_fijo"), MENSAJE_ADMIN_FIJO);
    assert.equal(
      getTargetRuleMessage("self_deactivate"),
      MENSAJE_NO_AUTODESACTIVAR,
    );
  });
});
