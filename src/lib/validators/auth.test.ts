import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { z } from "zod";

import {
  changeOwnPasswordSchema,
  changePasswordSchema,
  createUserSchema,
  loginSchema,
  resetPasswordSchema,
  setUserActiveSchema,
  updatePermissionSchema,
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

describe("changeOwnPasswordSchema", () => {
  const base = {
    currentPassword: "actual123",
    newPassword: "nuevaClave9",
    confirmPassword: "nuevaClave9",
  };

  it("acepta una nueva contraseña válida, confirmada y distinta a la actual", () => {
    const result = changeOwnPasswordSchema.safeParse(base);
    assert.equal(result.success, true);
  });

  it("rechaza confirmación distinta", () => {
    expectErrorMessage(
      changeOwnPasswordSchema,
      { ...base, confirmPassword: "otraClave9" },
      "Las contraseñas no coinciden.",
    );
  });

  it("rechaza la misma contraseña actual con mensaje propio de Ajustes", () => {
    expectErrorMessage(
      changeOwnPasswordSchema,
      {
        currentPassword: "actual123",
        newPassword: "actual123",
        confirmPassword: "actual123",
      },
      "La nueva contraseña debe ser distinta a la actual.",
    );
  });

  it("rechaza contraseña actual vacía con mensaje propio de Ajustes", () => {
    expectErrorMessage(
      changeOwnPasswordSchema,
      { ...base, currentPassword: "" },
      "La contraseña actual es obligatoria.",
    );
  });

  it("rechaza nueva contraseña de 7 caracteres", () => {
    expectErrorMessage(
      changeOwnPasswordSchema,
      {
        currentPassword: "actual123",
        newPassword: "1234567",
        confirmPassword: "1234567",
      },
      "La contraseña debe tener al menos 8 caracteres.",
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

describe("updatePermissionSchema", () => {
  const userId = "22222222-2222-4222-8222-222222222222";

  it("acepta usuario, módulo y nivel válidos", () => {
    const result = updatePermissionSchema.safeParse({
      userId,
      module: "estudio",
      level: "lector",
    });
    assert.equal(result.success, true);
    if (result.success) {
      assert.deepEqual(result.data, {
        userId,
        module: "estudio",
        level: "lector",
      });
    }
  });

  it("acepta los tres módulos y los tres niveles", () => {
    for (const moduleKey of ["horario", "estudio", "finanzas"] as const) {
      for (const level of ["sin_acceso", "lector", "editor"] as const) {
        assert.equal(
          updatePermissionSchema.safeParse({
            userId,
            module: moduleKey,
            level,
          }).success,
          true,
        );
      }
    }
  });

  it("rechaza usuario inválido", () => {
    expectErrorMessage(
      updatePermissionSchema,
      { userId: "no-es-uuid", module: "horario", level: "lector" },
      "El usuario no es válido.",
    );
  });

  it("rechaza módulo desconocido", () => {
    expectErrorMessage(
      updatePermissionSchema,
      { userId, module: "otro", level: "lector" },
      "El módulo no es válido.",
    );
  });

  it("rechaza nivel desconocido", () => {
    expectErrorMessage(
      updatePermissionSchema,
      { userId, module: "horario", level: "administrador" },
      "El nivel de permiso no es válido.",
    );
  });
});

describe("setUserActiveSchema", () => {
  const userId = "22222222-2222-4222-8222-222222222222";

  it("convierte 'true' y 'false' a booleano", () => {
    const activar = setUserActiveSchema.safeParse({
      userId,
      active: "true",
    });
    assert.equal(activar.success, true);
    if (activar.success) {
      assert.equal(activar.data.active, true);
    }

    const desactivar = setUserActiveSchema.safeParse({
      userId,
      active: "false",
    });
    assert.equal(desactivar.success, true);
    if (desactivar.success) {
      assert.equal(desactivar.data.active, false);
    }
  });

  it("rechaza estado distinto de 'true' o 'false'", () => {
    expectErrorMessage(
      setUserActiveSchema,
      { userId, active: "quizas" },
      "El estado del usuario no es válido.",
    );
    expectErrorMessage(
      setUserActiveSchema,
      { userId, active: null },
      "El estado del usuario no es válido.",
    );
  });

  it("rechaza usuario inválido", () => {
    expectErrorMessage(
      setUserActiveSchema,
      { userId: "no-es-uuid", active: "false" },
      "El usuario no es válido.",
    );
  });
});
