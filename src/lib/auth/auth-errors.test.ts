import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  mapLoginError,
  MENSAJE_CREDENCIALES_INVALIDAS,
  MENSAJE_CUENTA_DESACTIVADA,
  MENSAJE_DEMASIADOS_INTENTOS,
  MENSAJE_ERROR_INESPERADO,
  MENSAJE_SIN_CONEXION,
} from "./auth-errors.ts";

describe("mapLoginError", () => {
  it("usa el mismo mensaje genérico para todas las fallas de credenciales", () => {
    const casos = [
      { status: 400, code: "invalid_credentials", message: "Invalid login credentials" },
      { status: 400, code: "user_not_found" },
      { status: 400, code: "email_not_confirmed" },
      { status: 401, code: "invalid_grant" },
      { status: 422 },
      { status: 400 },
    ];

    for (const caso of casos) {
      assert.equal(mapLoginError(caso), MENSAJE_CREDENCIALES_INVALIDAS);
    }
  });

  it("no revela si el correo existe en el mensaje genérico", () => {
    assert.doesNotMatch(MENSAJE_CREDENCIALES_INVALIDAS, /correo no|no existe|no está registrado/i);
  });

  it("informa falta de conexión ante errores de red o tiempo de espera", () => {
    assert.equal(
      mapLoginError({ name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" }),
      MENSAJE_SIN_CONEXION,
    );
    assert.equal(mapLoginError(new TypeError("fetch failed")), MENSAJE_SIN_CONEXION);
    assert.equal(mapLoginError({ status: 408 }), MENSAJE_SIN_CONEXION);
    assert.equal(mapLoginError({ status: 504 }), MENSAJE_SIN_CONEXION);
    assert.equal(mapLoginError({ message: "ECONNREFUSED" }), MENSAJE_SIN_CONEXION);
  });

  it("distingue demasiados intentos", () => {
    assert.equal(mapLoginError({ status: 429 }), MENSAJE_DEMASIADOS_INTENTOS);
    assert.equal(
      mapLoginError({ code: "over_request_rate_limit" }),
      MENSAJE_DEMASIADOS_INTENTOS,
    );
  });

  it("avisa cuando la cuenta está desactivada o bloqueada en Auth", () => {
    assert.equal(mapLoginError({ code: "user_banned", status: 400 }), MENSAJE_CUENTA_DESACTIVADA);
  });

  it("cae en un mensaje genérico ante errores desconocidos o vacíos", () => {
    assert.equal(mapLoginError({ status: 500 }), MENSAJE_ERROR_INESPERADO);
    assert.equal(mapLoginError(new Error("algo raro")), MENSAJE_ERROR_INESPERADO);
    assert.equal(mapLoginError(null), MENSAJE_ERROR_INESPERADO);
    assert.equal(mapLoginError(undefined), MENSAJE_ERROR_INESPERADO);
  });
});
