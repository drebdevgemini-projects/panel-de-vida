import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { decideRoute, type GuardProfile } from "./route-guard.ts";

const activo: GuardProfile = {
  is_active: true,
  is_admin: false,
  must_change_password: false,
};

const admin: GuardProfile = { ...activo, is_admin: true };
const pendiente: GuardProfile = { ...activo, must_change_password: true };
const inactivo: GuardProfile = { ...activo, is_active: false };

describe("decideRoute sin sesión", () => {
  it("redirige a /acceso desde rutas protegidas", () => {
    for (const pathname of [
      "/hoy",
      "/ajustes",
      "/cambiar-clave",
      "/admin",
      "/admin/usuarios",
      "/estudio",
      "/estudio/sesion/123",
      "/horario",
      "/horario/pendientes",
      "/horario/mapa",
      "/horario/123",
      "/finanzas",
      "/finanzas/categorias",
      "/finanzas/presupuesto",
      "/finanzas/movimientos",
      "/finanzas/movimientos/nuevo",
      "/finanzas/movimientos/123/editar",
      "/finanzas/cuentas",
      "/finanzas/deudas",
      "/finanzas/cierre",
      "/finanzas/reportes",
      "/",
    ]) {
      assert.deepEqual(
        decideRoute({ pathname, hasSession: false, profile: null }),
        { action: "redirect", location: "/acceso" },
      );
    }
  });

  it("permite /acceso y rutas desconocidas", () => {
    for (const pathname of ["/acceso", "/otra"]) {
      assert.deepEqual(
        decideRoute({ pathname, hasSession: false, profile: null }),
        { action: "next" },
      );
    }
  });
});

describe("decideRoute con sesión", () => {
  it("cierra sesión si no existe el perfil", () => {
    assert.deepEqual(
      decideRoute({ pathname: "/hoy", hasSession: true, profile: null }),
      { action: "sign-out", location: "/acceso" },
    );
  });

  it("cierra sesión y avisa si el perfil está desactivado", () => {
    assert.deepEqual(
      decideRoute({ pathname: "/hoy", hasSession: true, profile: inactivo }),
      { action: "sign-out", location: "/acceso?estado=desactivado" },
    );
  });

  it("fuerza /cambiar-clave cuando hay cambio de contraseña pendiente", () => {
    for (const pathname of [
      "/hoy",
      "/ajustes",
      "/admin/usuarios",
      "/acceso",
      "/",
      "/finanzas",
      "/finanzas/presupuesto",
    ]) {
      assert.deepEqual(
        decideRoute({ pathname, hasSession: true, profile: pendiente }),
        { action: "redirect", location: "/cambiar-clave" },
      );
    }
  });

  it("permite permanecer en /cambiar-clave si el cambio está pendiente", () => {
    assert.deepEqual(
      decideRoute({
        pathname: "/cambiar-clave",
        hasSession: true,
        profile: pendiente,
      }),
      { action: "next" },
    );
  });

  it("saca de /, /acceso y /cambiar-clave cuando ya no hay cambio pendiente", () => {
    for (const pathname of ["/", "/acceso", "/cambiar-clave"]) {
      assert.deepEqual(
        decideRoute({ pathname, hasSession: true, profile: activo }),
        { action: "redirect", location: "/hoy" },
      );
    }
  });

  it("bloquea /admin/* a un usuario que no es administrador", () => {
    for (const pathname of ["/admin", "/admin/usuarios"]) {
      assert.deepEqual(
        decideRoute({ pathname, hasSession: true, profile: activo }),
        { action: "redirect", location: "/hoy?aviso=sin-permiso" },
      );
    }
  });

  it("permite /admin/* al administrador", () => {
    assert.deepEqual(
      decideRoute({
        pathname: "/admin/usuarios",
        hasSession: true,
        profile: admin,
      }),
      { action: "next" },
    );
  });

  it("no confunde prefijos parecidos con rutas protegidas", () => {
    assert.deepEqual(
      decideRoute({ pathname: "/administracion", hasSession: false, profile: null }),
      { action: "next" },
    );
    assert.deepEqual(
      decideRoute({ pathname: "/hoyx", hasSession: false, profile: null }),
      { action: "next" },
    );
    assert.deepEqual(
      decideRoute({ pathname: "/finanzasx", hasSession: false, profile: null }),
      { action: "next" },
    );
  });
});
