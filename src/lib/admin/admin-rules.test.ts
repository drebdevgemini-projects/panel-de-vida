import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  canModifyManagedUser,
  canSetUserActive,
} from "./admin-rules.ts";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

describe("canModifyManagedUser (permisos y restablecer clave)", () => {
  it("rechaza objetivo inexistente", () => {
    assert.deepEqual(canModifyManagedUser(null), {
      ok: false,
      reason: "not_found",
    });
  });

  it("rechaza la fila fija del administrador", () => {
    assert.deepEqual(canModifyManagedUser({ is_admin: true }), {
      ok: false,
      reason: "admin_fijo",
    });
  });

  it("permite un usuario familiar normal", () => {
    assert.deepEqual(canModifyManagedUser({ is_admin: false }), { ok: true });
  });
});

describe("canSetUserActive", () => {
  it("rechaza objetivo inexistente", () => {
    assert.deepEqual(
      canSetUserActive({
        callerId: ADMIN_ID,
        target: null,
        active: false,
      }),
      { ok: false, reason: "not_found" },
    );
  });

  it("impide que el administrador se desactive a sí mismo", () => {
    assert.deepEqual(
      canSetUserActive({
        callerId: ADMIN_ID,
        target: { id: ADMIN_ID, is_admin: true },
        active: false,
      }),
      { ok: false, reason: "self_deactivate" },
    );
  });

  it("rechaza cualquier cambio de estado sobre la fila admin", () => {
    assert.deepEqual(
      canSetUserActive({
        callerId: USER_ID,
        target: { id: ADMIN_ID, is_admin: true },
        active: false,
      }),
      { ok: false, reason: "admin_fijo" },
    );
    assert.deepEqual(
      canSetUserActive({
        callerId: ADMIN_ID,
        target: { id: ADMIN_ID, is_admin: true },
        active: true,
      }),
      { ok: false, reason: "admin_fijo" },
    );
  });

  it("permite desactivar y reactivar a un usuario familiar", () => {
    assert.deepEqual(
      canSetUserActive({
        callerId: ADMIN_ID,
        target: { id: USER_ID, is_admin: false },
        active: false,
      }),
      { ok: true },
    );
    assert.deepEqual(
      canSetUserActive({
        callerId: ADMIN_ID,
        target: { id: USER_ID, is_admin: false },
        active: true,
      }),
      { ok: true },
    );
  });
});
