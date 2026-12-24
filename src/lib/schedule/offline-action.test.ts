import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MENSAJE_SIN_CONEXION_ESCRITURA,
  wrapOfflineSafeAction,
} from "./offline-action.ts";

type SampleState = {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors: Record<string, string>;
};

describe("wrapOfflineSafeAction (RF-45)", () => {
  it("devuelve error en español sin llamar al servidor cuando no hay conexión", async () => {
    let called = false;
    const action = wrapOfflineSafeAction<SampleState>(
      async () => {
        called = true;
        return { status: "success", message: "ok", fieldErrors: {} };
      },
      (message) => ({ status: "error", message, fieldErrors: {} }),
      () => false,
    );

    const res = await action(
      { status: "idle", message: null, fieldErrors: {} },
      new FormData(),
    );
    assert.equal(called, false);
    assert.equal(res.status, "error");
    assert.equal(res.message, MENSAJE_SIN_CONEXION_ESCRITURA);
  });

  it("atrapa fallos de red al enviar la acción y devuelve error seguro", async () => {
    const action = wrapOfflineSafeAction<SampleState>(
      async () => {
        throw new TypeError("Failed to fetch");
      },
      (message) => ({ status: "error", message, fieldErrors: {} }),
      () => true,
    );

    const res = await action(
      { status: "idle", message: null, fieldErrors: {} },
      new FormData(),
    );
    assert.equal(res.status, "error");
    assert.equal(res.message, MENSAJE_SIN_CONEXION_ESCRITURA);
  });

  it("relanza señales internas NEXT_REDIRECT de Next.js", async () => {
    const redirectSignal = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;replace;/horario/123;303;",
    });
    const action = wrapOfflineSafeAction<SampleState>(
      async () => {
        throw redirectSignal;
      },
      (message) => ({ status: "error", message, fieldErrors: {} }),
      () => true,
    );

    await assert.rejects(
      () =>
        action(
          { status: "idle", message: null, fieldErrors: {} },
          new FormData(),
        ),
      (err) => err === redirectSignal,
    );
  });
});
