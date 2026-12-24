"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import type {
  ChangePasswordFieldErrors,
  ChangePasswordState,
} from "@/lib/auth/change-password-state";
import {
  mapCurrentPasswordError,
  mapNewPasswordError,
  MENSAJE_ACTUAL_INCORRECTA,
  MENSAJE_CLAVE_ACTUALIZADA,
  MENSAJE_CLAVE_IGUAL_A_ACTUAL,
  MENSAJE_CLAVE_IGUAL_A_TEMPORAL,
  MENSAJE_ERROR_CAMBIO_CLAVE,
  MENSAJE_TEMPORAL_INCORRECTA,
} from "@/lib/auth/password-errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerClient } from "@/lib/supabase/server";
import {
  changeOwnPasswordSchema,
  changePasswordSchema,
} from "@/lib/validators/auth";

const FIELD_NAMES = [
  "currentPassword",
  "newPassword",
  "confirmPassword",
] as const;

type PasswordFieldName = (typeof FIELD_NAMES)[number];
type ChangeMode = "temporal" | "ajustes";

function errorState(message: string): ChangePasswordState {
  return { status: "error", message, fieldErrors: {} };
}

async function runPasswordChange(
  formData: FormData,
  mode: ChangeMode,
): Promise<ChangePasswordState> {
  const schema =
    mode === "temporal" ? changePasswordSchema : changeOwnPasswordSchema;
  const parsed = schema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    const fieldErrors: ChangePasswordFieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (
        typeof field === "string" &&
        (FIELD_NAMES as readonly string[]).includes(field) &&
        !fieldErrors[field as PasswordFieldName]
      ) {
        fieldErrors[field as PasswordFieldName] = issue.message;
      }
    }
    return { status: "error", message: null, fieldErrors };
  }

  const { currentPassword, newPassword } = parsed.data;

  let supabase: Awaited<ReturnType<typeof createServerClient>>;
  try {
    supabase = await createServerClient();
  } catch {
    return errorState(MENSAJE_ERROR_CAMBIO_CLAVE);
  }

  let userId: string | null = null;
  let userEmail: string | null = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error && data.user) {
      userId = data.user.id;
      userEmail = data.user.email ?? null;
    }
  } catch {
    return errorState(MENSAJE_ERROR_CAMBIO_CLAVE);
  }

  if (!userId) {
    redirect("/acceso");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("email, is_active, must_change_password")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    return errorState(MENSAJE_ERROR_CAMBIO_CLAVE);
  }

  if (!profile) {
    redirect("/acceso");
  }

  if (!profile.is_active) {
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // El middleware cierra la sesión local en la siguiente navegación.
    }
    redirect("/acceso?estado=desactivado");
  }

  if (mode === "ajustes" && profile.must_change_password) {
    redirect("/cambiar-clave");
  }

  const email =
    typeof profile.email === "string" && profile.email.length > 0
      ? profile.email
      : userEmail;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!email || !supabaseUrl || !supabaseKey) {
    return errorState(MENSAJE_ERROR_CAMBIO_CLAVE);
  }

  // Cliente aislado (sin cookies ni persistencia) para confirmar que quien
  // cambia la clave conoce la contraseña actual.
  const verifyClient = createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  let verifyError: unknown = null;
  try {
    const { error } = await verifyClient.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    verifyError = error;
  } catch (error) {
    verifyError = error ?? new Error("No se pudo verificar la contraseña.");
  }

  if (verifyError) {
    const mapped = mapCurrentPasswordError(
      verifyError,
      mode === "ajustes"
        ? MENSAJE_ACTUAL_INCORRECTA
        : MENSAJE_TEMPORAL_INCORRECTA,
    );
    return {
      status: "error",
      message: mapped.message,
      fieldErrors: mapped.currentPassword
        ? { currentPassword: mapped.currentPassword }
        : {},
    };
  }

  let updateError: unknown = null;
  try {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    updateError = error;
  } catch (error) {
    updateError = error ?? new Error("No se pudo actualizar la contraseña.");
  }

  if (updateError) {
    const mapped = mapNewPasswordError(
      updateError,
      mode === "ajustes"
        ? MENSAJE_CLAVE_IGUAL_A_ACTUAL
        : MENSAJE_CLAVE_IGUAL_A_TEMPORAL,
    );
    return {
      status: "error",
      message: mapped.message,
      fieldErrors: mapped.newPassword
        ? { newPassword: mapped.newPassword }
        : {},
    };
  }

  // Solo si quedaba pendiente el cambio obligatorio se limpia la marca de la
  // propia fila (profiles no admite UPDATE directo desde el cliente por RLS).
  if (profile.must_change_password) {
    try {
      const admin = createAdminClient();
      const { data: updated, error: flagError } = await admin
        .from("profiles")
        .update({ must_change_password: false })
        .eq("id", userId)
        .select("id")
        .maybeSingle();

      if (flagError || !updated) {
        return errorState(MENSAJE_ERROR_CAMBIO_CLAVE);
      }
    } catch {
      return errorState(MENSAJE_ERROR_CAMBIO_CLAVE);
    }
  }

  return {
    status: "success",
    message: mode === "ajustes" ? MENSAJE_CLAVE_ACTUALIZADA : null,
    fieldErrors: {},
  };
}

/**
 * Cambio obligatorio de la contraseña temporal en el primer ingreso
 * (RF-15). Al completarlo redirige a Hoy.
 */
export async function changePasswordAction(
  _prevState: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const result = await runPasswordChange(formData, "temporal");
  if (result.status === "success") {
    redirect("/hoy");
  }
  return result;
}

/**
 * Cambio de contraseña propio desde Ajustes (RF-10). Mantiene la sesión
 * actual y no toca las cuentas ni sesiones de otros familiares.
 */
export async function changeOwnPasswordAction(
  _prevState: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  return runPasswordChange(formData, "ajustes");
}
