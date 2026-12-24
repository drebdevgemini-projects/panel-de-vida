import assert from "node:assert/strict";
import test from "node:test";

import {
  mapFinanceGuardFailure,
  mapFinanceValidationFieldErrors,
} from "./action-errors.ts";
import {
  getFinanceRpcErrorKey,
  mapFinanceRpcError,
  MENSAJE_CONFLICTO_IDEMPOTENCIA,
  MENSAJE_MES_CERRADO,
  MENSAJE_SIN_PERMISO_FINANZAS,
} from "./errors.ts";

test("mapea claves estables de RPC a mensajes en español", () => {
  assert.equal(
    mapFinanceRpcError({ message: "finance_forbidden: sin acceso" }).message,
    MENSAJE_SIN_PERMISO_FINANZAS,
  );
  assert.equal(
    mapFinanceRpcError({ message: "finance_month_closed" }).message,
    MENSAJE_MES_CERRADO,
  );
  assert.equal(
    mapFinanceRpcError({ details: "finance_idempotency_conflict" }).message,
    MENSAJE_CONFLICTO_IDEMPOTENCIA,
  );
  assert.equal(getFinanceRpcErrorKey({ message: "desconocido" }), null);
  const fallback = mapFinanceRpcError({ message: "boom" });
  assert.equal(fallback.code, "server");
  assert.match(fallback.message, /No pudimos completar/);
});

test("mapea fallos de guarda y campos Zod", () => {
  assert.equal(mapFinanceGuardFailure("forbidden", { adminOnly: true }).message, "Solo el administrador puede cerrar el mes.");
  assert.equal(mapFinanceGuardFailure("pending", { adminOnly: false }).code, "forbidden");
  assert.equal(mapFinanceGuardFailure("error", { adminOnly: false }).code, "server");
  const fields = mapFinanceValidationFieldErrors([
    { path: ["items", 0, "baseAmount"], message: "Monto inválido." },
    { path: [], message: "Error general." },
  ]);
  assert.equal(fields["items.0.baseAmount"], "Monto inválido.");
  assert.equal(fields.items, "Monto inválido.");
  assert.equal(fields.general, "Error general.");
});
