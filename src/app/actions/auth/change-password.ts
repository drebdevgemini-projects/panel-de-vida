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
  MENSAJE_ERROR_CAMBIO_CLAVE,
} from "@/lib/auth/password-errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { changePasswordSchema } from "@/lib/validators/auth";

const FIELD_NAMES = [
  "currentPassword",
  "newPassword",
  "confirmPassword",
] as const;

type PasswordFieldName = (typeof FIELD_NAMES)[number];

function errorState(message: string): ChangePasswordState {
  return { status: "error", message, fieldErrors: {} };
}

/**
 * Cambio de contraseña del usuario autenticado (RF-10, RF-15).
 * Verifica la contraseña temporal contra Auth, actualiza la nueva clave en
 * Supabase Auth y limpia `must_change_password` solo en la fila propia.
 */
export async function changePasswordAction(
  _prevState: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const parsed = changePasswordSchema.safeParse({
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
    .select("email, is_active")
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
  // cambia la clave conoce la contraseña temporal actual.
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
    const mapped = mapCurrentPasswordError(verifyError);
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
    const mapped = mapNewPasswordError(updateError);
    return {
      status: "error",
      message: mapped.message,
      fieldErrors: mapped.newPassword
        ? { newPassword: mapped.newPassword }
        : {},
    };
  }

  // Sesión y contraseña temporal ya verificadas: se limpia únicamente la
  // marca de cambio obligatorio de la propia fila (profiles no admite UPDATE
  // directo desde el cliente por RLS).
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

  redirect("/hoy");
}
