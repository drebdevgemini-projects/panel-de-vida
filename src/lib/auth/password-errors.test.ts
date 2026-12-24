import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MENSAJE_CUENTA_DESACTIVADA,
  MENSAJE_DEMASIADOS_INTENTOS,
  MENSAJE_SIN_CONEXION,
} from "./auth-errors.ts";
import {
  mapCurrentPasswordError,
  mapNewPasswordError,
  MENSAJE_ACTUAL_INCORRECTA,
  MENSAJE_CLAVE_DEBIL,
  MENSAJE_CLAVE_IGUAL_A_ACTUAL,
  MENSAJE_CLAVE_IGUAL_A_TEMPORAL,
  MENSAJE_ERROR_CAMBIO_CLAVE,
  MENSAJE_TEMPORAL_INCORRECTA,
} from "./password-errors.ts";

describe("mapCurrentPasswordError", () => {
  it("marca el campo cuando la contraseña temporal no coincide", () => {
    for (const caso of [
      { status: 400, code: "invalid_credentials" },
      { status: 400, code: "invalid_grant" },
      { status: 422 },
    ]) {
      const result = mapCurrentPasswordError(caso);
      assert.equal(result.currentPassword, MENSAJE_TEMPORAL_INCORRECTA);
      assert.equal(result.message, null);
    }
  });

  it("informa problemas de conexión, límite de intentos y cuenta bloqueada", () => {
    assert.equal(
      mapCurrentPasswordError({ name: "AuthRetryableFetchError", status: 0 }).message,
      MENSAJE_SIN_CONEXION,
    );
    assert.equal(
      mapCurrentPasswordError({ status: 429 }).message,
      MENSAJE_DEMASIADOS_INTENTOS,
    );
    assert.equal(
      mapCurrentPasswordError({ code: "user_banned" }).message,
      MENSAJE_CUENTA_DESACTIVADA,
    );
  });

  it("oculta errores desconocidos detrás de un mensaje genérico", () => {
    const result = mapCurrentPasswordError(new Error("boom interno"));
    assert.equal(result.currentPassword, undefined);
    assert.equal(result.message, MENSAJE_ERROR_CAMBIO_CLAVE);
  });

  it("permite personalizar el mensaje de contraseña incorrecta para Ajustes", () => {
    const result = mapCurrentPasswordError(
      { status: 400, code: "invalid_credentials" },
      MENSAJE_ACTUAL_INCORRECTA,
    );
    assert.equal(result.currentPassword, MENSAJE_ACTUAL_INCORRECTA);
    assert.equal(result.message, null);
  });
});

describe("mapNewPasswordError", () => {
  it("asocia la clave repetida al campo de nueva contraseña", () => {
    const result = mapNewPasswordError({ code: "same_password", status: 422 });
    assert.equal(result.newPassword, MENSAJE_CLAVE_IGUAL_A_TEMPORAL);
    assert.equal(result.message, null);
  });

  it("asocia una clave débil al campo de nueva contraseña", () => {
    const result = mapNewPasswordError({
      code: "weak_password",
      message: "Password should be at least 6 characters.",
    });
    assert.equal(result.newPassword, MENSAJE_CLAVE_DEBIL);
    assert.equal(result.message, null);
  });

  it("informa red, intentos excesivos y cuenta bloqueada", () => {
    assert.equal(mapNewPasswordError({ message: "Failed to fetch" }).message, MENSAJE_SIN_CONEXION);
    assert.equal(mapNewPasswordError({ status: 429 }).message, MENSAJE_DEMASIADOS_INTENTOS);
    assert.equal(mapNewPasswordError({ code: "user_banned" }).message, MENSAJE_CUENTA_DESACTIVADA);
  });

  it("no revela errores internos del servidor", () => {
    const result = mapNewPasswordError({ status: 500, message: "database exploded" });
    assert.equal(result.message, MENSAJE_ERROR_CAMBIO_CLAVE);
    assert.equal(result.newPassword, undefined);
  });

  it("permite personalizar el mensaje de clave repetida para Ajustes", () => {
    const result = mapNewPasswordError(
      { code: "same_password", status: 422 },
      MENSAJE_CLAVE_IGUAL_A_ACTUAL,
    );
    assert.equal(result.newPassword, MENSAJE_CLAVE_IGUAL_A_ACTUAL);
    assert.equal(result.message, null);
  });
});
