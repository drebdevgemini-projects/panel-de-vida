import { z } from "zod";

const emailOrAliasSchema = z
  .string({ error: "El correo o alias es obligatorio." })
  .trim()
  .min(1, { error: "El correo o alias es obligatorio." })
  .max(254, { error: "El correo o alias es demasiado largo." })
  .toLowerCase()
  .pipe(
    z.email({
      pattern: z.regexes.html5Email,
      error: "Escribe un correo o alias válido.",
    }),
  );

const displayNameSchema = z
  .string({ error: "El nombre es obligatorio." })
  .trim()
  .min(1, { error: "El nombre es obligatorio." })
  .max(80, { error: "El nombre no puede superar 80 caracteres." });

export const passwordSchema = z
  .string({ error: "La contraseña es obligatoria." })
  .min(8, { error: "La contraseña debe tener al menos 8 caracteres." })
  .max(72, { error: "La contraseña no puede superar 72 caracteres." });

export const loginSchema = z.object({
  email: emailOrAliasSchema,
  password: z
    .string({ error: "La contraseña es obligatoria." })
    .min(1, { error: "La contraseña es obligatoria." })
    .max(72, { error: "La contraseña no puede superar 72 caracteres." }),
});

export const createUserSchema = z.object({
  displayName: displayNameSchema,
  email: emailOrAliasSchema,
  temporaryPassword: passwordSchema,
});

function createPasswordChangeSchema(currentLabel: "temporal" | "actual") {
  return z
    .object({
      currentPassword: z
        .string({
          error: `La contraseña ${currentLabel} es obligatoria.`,
        })
        .min(1, {
          error: `La contraseña ${currentLabel} es obligatoria.`,
        }),
      newPassword: passwordSchema,
      confirmPassword: z
        .string({ error: "Confirma la nueva contraseña." })
        .min(1, { error: "Confirma la nueva contraseña." }),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      path: ["confirmPassword"],
      error: "Las contraseñas no coinciden.",
    })
    .refine((data) => data.newPassword !== data.currentPassword, {
      path: ["newPassword"],
      error: `La nueva contraseña debe ser distinta a la ${currentLabel}.`,
    });
}

/** Cambio obligatorio en el primer ingreso (RF-15). */
export const changePasswordSchema = createPasswordChangeSchema("temporal");

/** Cambio de contraseña propio desde Ajustes (RF-10). */
export const changeOwnPasswordSchema = createPasswordChangeSchema("actual");

export const resetPasswordSchema = z.object({
  userId: z.uuid({ error: "El usuario no es válido." }),
  temporaryPassword: passwordSchema,
});

export const UPDATE_PERMISSION_MODULES = [
  "horario",
  "estudio",
  "finanzas",
] as const;

export const UPDATE_PERMISSION_LEVELS = [
  "sin_acceso",
  "lector",
  "editor",
] as const;

export const updatePermissionSchema = z.object({
  userId: z.uuid({ error: "El usuario no es válido." }),
  module: z.enum(UPDATE_PERMISSION_MODULES, {
    error: "El módulo no es válido.",
  }),
  level: z.enum(UPDATE_PERMISSION_LEVELS, {
    error: "El nivel de permiso no es válido.",
  }),
});

export const setUserActiveSchema = z.object({
  userId: z.uuid({ error: "El usuario no es válido." }),
  active: z
    .enum(["true", "false"], {
      error: "El estado del usuario no es válido.",
    })
    .transform((value) => value === "true"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ChangeOwnPasswordInput = z.infer<typeof changeOwnPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UpdatePermissionInput = z.infer<typeof updatePermissionSchema>;
export type SetUserActiveInput = z.infer<typeof setUserActiveSchema>;
