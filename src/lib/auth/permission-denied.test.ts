import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  handlePermissionDenied,
  isPermissionDeniedError,
  PERMISO_DENEGADO_URL,
} from "./permission-denied.ts";

function fakeRouter() {
  const calls: string[] = [];
  return {
    calls,
    replace(href: string) {
      calls.push(`replace:${href}`);
    },
    refresh() {
      calls.push("refresh");
    },
  };
}

describe("isPermissionDeniedError", () => {
  it("detecta status 403, códigos de permiso y mensajes de acceso denegado", () => {
    assert.equal(isPermissionDeniedError({ status: 403 }), true);
    assert.equal(isPermissionDeniedError({ code: "42501" }), true);
    assert.equal(isPermissionDeniedError({ code: "PGRST301" }), true);
    assert.equal(isPermissionDeniedError({ code: "403" }), true);
    assert.equal(
      isPermissionDeniedError({ message: "permission denied for table" }),
      true,
    );
    assert.equal(isPermissionDeniedError({ message: "Acceso denegado" }), true);
  });

  it("ignora otros errores y valores no objeto", () => {
    assert.equal(isPermissionDeniedError({ status: 500 }), false);
    assert.equal(isPermissionDeniedError({ code: "PGRST116" }), false);
    assert.equal(isPermissionDeniedError(null), false);
    assert.equal(isPermissionDeniedError("error"), false);
  });
});

describe("handlePermissionDenied", () => {
  it("redirige a Hoy con aviso y refresca ante un 403", () => {
    const router = fakeRouter();
    assert.equal(handlePermissionDenied(router, { status: 403 }), true);
    assert.deepEqual(router.calls, [
      `replace:${PERMISO_DENEGADO_URL}`,
      "refresh",
    ]);
    assert.equal(PERMISO_DENEGADO_URL, "/hoy?aviso=sin-permiso");
  });

  it("no navega ante errores distintos", () => {
    const router = fakeRouter();
    assert.equal(handlePermissionDenied(router, { status: 500 }), false);
    assert.deepEqual(router.calls, []);
  });
});
