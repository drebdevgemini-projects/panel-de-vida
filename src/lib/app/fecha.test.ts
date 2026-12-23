import assert from "node:assert/strict";
import test from "node:test";

import { formatFechaLarga } from "./fecha.ts";

test("usa la hora local de Bogotá aunque en UTC ya sea otro día", () => {
  assert.equal(
    formatFechaLarga(new Date("2026-12-23T03:00:00Z")),
    "Martes 22 de diciembre",
  );
  assert.equal(
    formatFechaLarga(new Date("2026-12-23T15:00:00Z")),
    "Miércoles 23 de diciembre",
  );
});

test("inicia con mayúscula y sin coma", () => {
  const texto = formatFechaLarga(new Date("2026-12-22T18:00:00Z"));
  assert.equal(texto, "Martes 22 de diciembre");
  assert.equal(texto.includes(","), false);
});
