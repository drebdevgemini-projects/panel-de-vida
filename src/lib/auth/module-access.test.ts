import assert from "node:assert/strict";
import test from "node:test";

import {
  APP_MODULES,
  getAccessLabel,
  getVisibleModules,
  MODULE_CATALOG,
} from "./module-access.ts";

test("catálogo: orden y etiquetas exactas de los módulos", () => {
  assert.deepEqual([...APP_MODULES], ["horario", "finanzas", "estudio"]);
  assert.equal(MODULE_CATALOG.horario.label, "Horario semanal");
  assert.equal(MODULE_CATALOG.horario.shortLabel, "Horario");
  assert.equal(MODULE_CATALOG.finanzas.label, "Finanzas");
  assert.equal(MODULE_CATALOG.estudio.label, "Estudio bíblico");
  assert.equal(MODULE_CATALOG.estudio.shortLabel, "Estudio");
});

test("sin acceso en los tres módulos devuelve lista vacía", () => {
  const visible = getVisibleModules({
    isAdmin: false,
    permissions: [
      { module: "horario", level: "sin_acceso" },
      { module: "estudio", level: "sin_acceso" },
      { module: "finanzas", level: "sin_acceso" },
    ],
  });
  assert.deepEqual(visible, []);
});

test("Lector en Horario devuelve únicamente Horario", () => {
  const visible = getVisibleModules({
    isAdmin: false,
    permissions: [
      { module: "horario", level: "lector" },
      { module: "estudio", level: "sin_acceso" },
      { module: "finanzas", level: "sin_acceso" },
    ],
  });
  assert.equal(visible.length, 1);
  assert.equal(visible[0].key, "horario");
  assert.equal(visible[0].label, "Horario semanal");
  assert.equal(visible[0].access, "lector");
});

test("Lector y Editor se incluyen en el orden del catálogo", () => {
  const visible = getVisibleModules({
    isAdmin: false,
    permissions: [
      { module: "estudio", level: "lector" },
      { module: "finanzas", level: "editor" },
      { module: "horario", level: "sin_acceso" },
    ],
  });
  assert.deepEqual(
    visible.map((module) => [module.key, module.access]),
    [
      ["finanzas", "editor"],
      ["estudio", "lector"],
    ],
  );
});

test("admin ve los tres módulos aunque su matriz esté en sin_acceso", () => {
  const visible = getVisibleModules({
    isAdmin: true,
    permissions: [
      { module: "horario", level: "sin_acceso" },
      { module: "estudio", level: "sin_acceso" },
      { module: "finanzas", level: "sin_acceso" },
    ],
  });
  assert.deepEqual(
    visible.map((module) => [module.key, module.access]),
    [
      ["horario", "admin"],
      ["finanzas", "admin"],
      ["estudio", "admin"],
    ],
  );
});

test("filas desconocidas o con nivel inválido se ignoran", () => {
  const visible = getVisibleModules({
    isAdmin: false,
    permissions: [
      { module: "otro", level: "editor" },
      { module: "horario", level: "superadmin" },
      { module: "finanzas", level: "lector" },
    ],
  });
  assert.deepEqual(
    visible.map((module) => module.key),
    ["finanzas"],
  );
});

test("etiquetas de nivel exactas", () => {
  assert.equal(getAccessLabel("lector"), "Lector");
  assert.equal(getAccessLabel("editor"), "Editor");
  assert.equal(getAccessLabel("admin"), "Administrador");
});
