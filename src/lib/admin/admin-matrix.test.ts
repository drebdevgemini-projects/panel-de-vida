import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildAdminMatrix, getInitial } from "./admin-matrix.ts";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

describe("buildAdminMatrix", () => {
  it("deja los módulos sin permiso en sin_acceso y ubica al admin primero", () => {
    const matrix = buildAdminMatrix(
      [
        {
          id: USER_ID,
          email: "laura@familia.local",
          display_name: "Laura",
          is_admin: false,
          is_active: true,
          must_change_password: false,
        },
        {
          id: ADMIN_ID,
          email: "david@familia.local",
          display_name: "David",
          is_admin: true,
          is_active: true,
          must_change_password: false,
        },
      ],
      [{ user_id: USER_ID, module: "horario", level: "lector" }],
    );

    assert.equal(matrix[0].id, ADMIN_ID);
    assert.equal(matrix[0].isAdmin, true);
    assert.deepEqual(matrix[1].levels, {
      horario: "lector",
      finanzas: "sin_acceso",
      estudio: "sin_acceso",
    });
  });

  it("ignora permisos de usuarios ajenos, módulos desconocidos y niveles inválidos", () => {
    const matrix = buildAdminMatrix(
      [
        {
          id: USER_ID,
          email: "mateo@familia.local",
          display_name: "Mateo",
          is_admin: false,
          is_active: false,
          must_change_password: true,
        },
      ],
      [
        { user_id: "otro-id", module: "horario", level: "editor" },
        { user_id: USER_ID, module: "inventado", level: "editor" },
        { user_id: USER_ID, module: "finanzas", level: "superadmin" },
        { user_id: USER_ID, module: "estudio", level: "editor" },
      ],
    );

    assert.equal(matrix.length, 1);
    assert.equal(matrix[0].isActive, false);
    assert.equal(matrix[0].mustChangePassword, true);
    assert.deepEqual(matrix[0].levels, {
      horario: "sin_acceso",
      finanzas: "sin_acceso",
      estudio: "editor",
    });
  });
});

describe("getInitial", () => {
  it("toma la primera letra en mayúscula y tolera texto vacío", () => {
    assert.equal(getInitial("David"), "D");
    assert.equal(getInitial("  ángela"), "Á");
    assert.equal(getInitial("   "), "?");
  });
});
