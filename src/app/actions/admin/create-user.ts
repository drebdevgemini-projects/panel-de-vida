"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  isDuplicateUserError,
  mapCreateUserError,
  mapGuardFailure,
  MENSAJE_CORREO_DUPLICADO,
  MENSAJE_ERROR_ADMIN,
} from "@/lib/admin/admin-errors";
import { requireAdmin } from "@/lib/admin/admin-guard";
import type {
  CreateUserFieldErrors,
  CreateUserState,
} from "@/lib/admin/admin-state";
import { APP_MODULES } from "@/lib/auth/module-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserSchema } from "@/lib/validators/auth";

const FIELD_NAMES = ["displayName", "email", "temporaryPassword"] as const;

type CreateUserFieldName = (typeof FIELD_NAMES)[number];

function errorState(
  message: string | null,
  fieldErrors: CreateUserFieldErrors = {},
  code: CreateUserState["code"] = "server",
): CreateUserState {
  return { status: "error", message, fieldErrors, code };
}

function refreshViews() {
  revalidatePath("/hoy");
  revalidatePath("/admin/usuarios");
}

/**
 * Crea una cuenta familiar con contraseña temporal (RF-5).
 * La cuenta nace activa, con cambio obligatorio pendiente y `Sin acceso`
 * en los tres módulos. Solo un administrador puede invocarla.
 */
export async function createUserAction(
  _prevState: CreateUserState,
  formData: FormData,
): Promise<CreateUserState> {
  const guard = await requireAdmin();
  if (!guard.ok) {
    if (guard.reason === "unauthenticated") {
      redirect("/acceso");
    }
    const failure = mapGuardFailure(guard.reason);
    return errorState(failure.message, {}, failure.code);
  }

  const parsed = createUserSchema.safeParse({
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    temporaryPassword: formData.get("temporaryPassword"),
  });

  if (!parsed.success) {
    const fieldErrors: CreateUserFieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (
        typeof field === "string" &&
        (FIELD_NAMES as readonly string[]).includes(field) &&
        !fieldErrors[field as CreateUserFieldName]
      ) {
        fieldErrors[field as CreateUserFieldName] = issue.message;
      }
    }
    return errorState(null, fieldErrors, "validation");
  }

  const { displayName, email, temporaryPassword } = parsed.data;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return errorState(MENSAJE_ERROR_ADMIN);
  }

  // Si el correo ya existe en perfiles (aunque la cuenta esté desactivada),
  // se rechaza antes de tocar Auth para no dejar residuos.
  try {
    const { data, error } = await admin
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (error) {
      return errorState(MENSAJE_ERROR_ADMIN);
    }
    if (data) {
      return errorState(null, { email: MENSAJE_CORREO_DUPLICADO }, "conflict");
    }
  } catch {
    return errorState(MENSAJE_ERROR_ADMIN);
  }

  let createdId: string | null = null;
  let createError: unknown = null;
  try {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
    });
    if (error) {
      createError = error;
    } else {
      createdId = data.user?.id ?? null;
      if (!createdId) {
        createError = new Error("La cuenta creada no devolvió identificador.");
      }
    }
  } catch (error) {
    createError = error;
  }

  if (createError || !createdId) {
    const mapped = mapCreateUserError(createError);
    return errorState(mapped.message, mapped.fieldErrors, mapped.code);
  }

  const userId = createdId;

  async function compensarCuentaCreada() {
    try {
      await admin.auth.admin.deleteUser(userId);
    } catch {
      // No se expone el detalle; el error original se reporta abajo.
    }
  }

  let profileError: unknown = null;
  try {
    const { error } = await admin.from("profiles").insert({
      id: userId,
      email,
      display_name: displayName,
      is_admin: false,
      is_active: true,
      must_change_password: true,
    });
    profileError = error;
  } catch (error) {
    profileError = error;
  }

  if (profileError) {
    await compensarCuentaCreada();
    if (isDuplicateUserError(profileError)) {
      return errorState(null, { email: MENSAJE_CORREO_DUPLICADO }, "conflict");
    }
    return errorState(MENSAJE_ERROR_ADMIN);
  }

  let permissionsError: unknown = null;
  try {
    const rows = APP_MODULES.map((module) => ({
      user_id: userId,
      module,
      level: "sin_acceso" as const,
    }));
    const { error } = await admin
      .from("user_module_permissions")
      .insert(rows);
    permissionsError = error;
  } catch (error) {
    permissionsError = error;
  }

  if (permissionsError) {
    await compensarCuentaCreada();
    return errorState(MENSAJE_ERROR_ADMIN);
  }

  try {
    refreshViews();
  } catch {
    // La interfaz refresca sus datos en la siguiente navegación.
  }

  return {
    status: "success",
    message:
      "Cuenta creada. Comparte la contraseña temporal y pídele que la cambie al entrar.",
    fieldErrors: {},
    created: { id: userId, email, displayName },
  };
}
