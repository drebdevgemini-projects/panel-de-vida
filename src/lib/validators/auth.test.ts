import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { z } from "zod";

import {
  changePasswordSchema,
  createUserSchema,
  loginSchema,
  resetPasswordSchema,
} from "./auth.ts";

function expectErrorMessage(
  schema: z.ZodType,
  input: unknown,
  expectedMessage: string,
) {
  const result = schema.safeParse(input);
  assert.equal(result.success, false);
  if (!result.success) {
    const messages = result.error.issues.map((issue) => issue.message);
    assert.ok(
      messages.includes(expectedMessage),
      `Se esperaba "${expectedMessage}" y se obtuvo: ${messages.join(" | ")}`,
    );
  }
}

describe("loginSchema", () => {
  it("acepta un correo válido y normaliza espacios y mayúsculas", () => {
    const result = loginSchema.safeParse({
      email: "  Ana@Familia.Local ",
      password: "secreta123",
    });
    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.email, "ana@familia.local");
    }
  });

  it("acepta un alias interno @familia.local", () => {
    const result = loginSchema.safeParse({
      email: "nombre@familia.local",
      password: "secreta123",
    });
    assert.equal(result.success, true);
  });

  it("rechaza correo vacío", () => {
    expectErrorMessage(
      loginSchema,
      { email: "   ", password: "secreta123" },
      "El correo o alias es obligatorio.",
    );
  });

  it("rechaza correo malformado", () => {
    expectErrorMessage(
      loginSchema,
      { email: "ana@", password: "secreta123" },
      "Escribe un correo o alias válido.",
    );
  });

  it("rechaza contraseña vacía", () => {
    expectErrorMessage(
      loginSchema,
      { email: "ana@familia.local", password: "" },
      "La contraseña es obligatoria.",
    );
  });
});

describe("createUserSchema", () => {
  it("acepta nombre, correo y contraseña temporal de 8 caracteres", () => {
    const result = createUserSchema.safeParse({
      displayName: "  María  ",
      email: "maria@familia.local",
      temporaryPassword: "12345678",
    });
    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.displayName, "María");
    }
  });

  it("rechaza contraseña temporal de 7 caracteres", () => {
    expectErrorMessage(
      createUserSchema,
      {
        displayName: "María",
        email: "maria@familia.local",
        temporaryPassword: "1234567",
      },
      "La contraseña debe tener al menos 8 caracteres.",
    );
  });

  it("rechaza nombre vacío", () => {
    expectErrorMessage(
      createUserSchema,
      {
        displayName: "   ",
        email: "maria@familia.local",
        temporaryPassword: "12345678",
      },
      "El nombre es obligatorio.",
    );
  });
});

describe("changePasswordSchema", () => {
  const base = {
    currentPassword: "temporal1",
    newPassword: "nuevaClave9",
    confirmPassword: "nuevaClave9",
  };

  it("acepta una nueva contraseña válida, confirmada y distinta a la temporal", () => {
    const result = changePasswordSchema.safeParse(base);
    assert.equal(result.success, true);
  });

  it("rechaza confirmación distinta", () => {
    expectErrorMessage(
      changePasswordSchema,
      { ...base, confirmPassword: "otraClave9" },
      "Las contraseñas no coinciden.",
    );
  });

  it("rechaza la misma contraseña temporal", () => {
    expectErrorMessage(
      changePasswordSchema,
      {
        currentPassword: "temporal1",
        newPassword: "temporal1",
        confirmPassword: "temporal1",
      },
      "La nueva contraseña debe ser distinta a la temporal.",
    );
  });

  it("rechaza nueva contraseña de 7 caracteres", () => {
    expectErrorMessage(
      changePasswordSchema,
      {
        currentPassword: "temporal1",
        newPassword: "1234567",
        confirmPassword: "1234567",
      },
      "La contraseña debe tener al menos 8 caracteres.",
    );
  });

  it("rechaza contraseña temporal vacía", () => {
    expectErrorMessage(
      changePasswordSchema,
      { ...base, currentPassword: "" },
      "La contraseña temporal es obligatoria.",
    );
  });
});

describe("resetPasswordSchema", () => {
  const userId = "22222222-2222-4222-8222-222222222222";

  it("acepta usuario válido y contraseña temporal de 8 caracteres", () => {
    const result = resetPasswordSchema.safeParse({
      userId,
      temporaryPassword: "12345678",
    });
    assert.equal(result.success, true);
  });

  it("rechaza identificador de usuario inválido", () => {
    expectErrorMessage(
      resetPasswordSchema,
      { userId: "no-es-uuid", temporaryPassword: "12345678" },
      "El usuario no es válido.",
    );
  });

  it("rechaza contraseña temporal corta", () => {
    expectErrorMessage(
      resetPasswordSchema,
      { userId, temporaryPassword: "corta" },
      "La contraseña debe tener al menos 8 caracteres.",
    );
  });
});
