import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildAccountSubmitPayload,
  buildMovementSubmitPayload,
} from "./form-payloads.ts";
import {
  financeAccountFormSchema,
  financeMovementFormSchema,
} from "./validators.ts";

const ACC_1 = "11111111-1111-4111-8111-111111111111";
const ACC_2 = "22222222-2222-4222-8222-222222222222";
const CAT_1 = "33333333-3333-4333-8333-333333333333";
const DEBT_1 = "44444444-4444-4444-8444-444444444444";

describe("buildAccountSubmitPayload", () => {
  it("preserva el tipo ahorro enviado en FormData al crear una cuenta", () => {
    const fd = new FormData();
    fd.set("name", "Fondo Familia");
    fd.set("kind", "ahorro");
    fd.set("initialBalance", "300.000");

    const payload = buildAccountSubmitPayload(fd);
    assert.equal(payload.kind, "ahorro");
    assert.equal(payload.initialBalance, 300000);
    const parsed = financeAccountFormSchema.safeParse(payload);
    assert.equal(parsed.success, true);
  });

  it("no convierte silenciosamente kind ausente en 'cuenta'", () => {
    const fd = new FormData();
    fd.set("name", "Fondo Familia");
    fd.set("initialBalance", "300000");

    const payload = buildAccountSubmitPayload(fd);
    const parsed = financeAccountFormSchema.safeParse(payload);
    assert.equal(parsed.success, false);
  });
});

describe("buildMovementSubmitPayload", () => {
  it("construye payload válido para ingreso, transferencia y pago de deuda", () => {
    const ingresoFd = new FormData();
    ingresoFd.set("monthStart", "2026-12-01");
    ingresoFd.set("kind", "ingreso");
    ingresoFd.set("amount", "1500000");
    ingresoFd.set("occurredOn", "2026-12-15");
    ingresoFd.set("description", "Salario quincena");
    ingresoFd.set("accountId", ACC_1);

    const ingresoPayload = buildMovementSubmitPayload(ingresoFd, "2026-12-01");
    assert.equal(ingresoPayload.kind, "ingreso");
    assert.equal(
      financeMovementFormSchema.safeParse(ingresoPayload).success,
      true,
    );

    const transferFd = new FormData();
    transferFd.set("monthStart", "2026-12-01");
    transferFd.set("kind", "transferencia");
    transferFd.set("amount", "200000");
    transferFd.set("occurredOn", "2026-12-16");
    transferFd.set("description", "Traslado ahorro");
    transferFd.set("accountId", ACC_1);
    transferFd.set("destinationAccountId", ACC_2);

    const transferPayload = buildMovementSubmitPayload(
      transferFd,
      "2026-12-01",
    );
    assert.equal(transferPayload.kind, "transferencia");
    assert.equal(transferPayload.destinationAccountId, ACC_2);
    assert.equal(
      financeMovementFormSchema.safeParse(transferPayload).success,
      true,
    );

    const pagoFd = new FormData();
    pagoFd.set("monthStart", "2026-12-01");
    pagoFd.set("kind", "pago_deuda");
    pagoFd.set("amount", "230000");
    pagoFd.set("principalAmount", "200000");
    pagoFd.set("interestAmount", "30000");
    pagoFd.set("occurredOn", "2026-12-18");
    pagoFd.set("description", "Abono moto");
    pagoFd.set("accountId", ACC_1);
    pagoFd.set("debtId", DEBT_1);
    pagoFd.set("categoryId", CAT_1);

    const pagoPayload = buildMovementSubmitPayload(pagoFd, "2026-12-01");
    assert.equal(pagoPayload.kind, "pago_deuda");
    assert.equal(pagoPayload.principalAmount, 200000);
    assert.equal(pagoPayload.interestAmount, 30000);
    assert.equal(pagoPayload.categoryId, CAT_1);
    assert.equal(
      financeMovementFormSchema.safeParse(pagoPayload).success,
      true,
    );
  });

  it("no fuerza kind ausente a 'gasto'", () => {
    const fd = new FormData();
    fd.set("monthStart", "2026-12-01");
    fd.set("amount", "1500000");
    fd.set("occurredOn", "2026-12-15");
    fd.set("description", "Salario quincena");
    fd.set("accountId", ACC_1);

    const payload = buildMovementSubmitPayload(fd, "2026-12-01");
    assert.equal(financeMovementFormSchema.safeParse(payload).success, false);
  });
});
