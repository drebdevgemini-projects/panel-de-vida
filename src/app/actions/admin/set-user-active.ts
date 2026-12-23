"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  mapGuardFailure,
  MENSAJE_DESACTIVACION_INCOMPLETA,
  MENSAJE_ERROR_ADMIN,
} from "@/lib/admin/admin-errors";
import { requireAdmin } from "@/lib/admin/admin-guard";
import {
  canSetUserActive,
  getTargetRuleMessage,
} from "@/lib/admin/admin-rules";
import type { SetUserActiveState } from "@/lib/admin/admin-state";
import { createAdminClient } from "@/lib/supabase/admin";
import { setUserActiveSchema } from "@/lib/validators/auth";

/** Bloqueo de larga duración en Auth mientras `profiles.is_active = false`. */
const BAN_DURACION_DESACTIVADO = "876000h";

function errorState(
  message: string,
  code: SetUserActiveState["code"] = "server",
): SetUserActiveState {
  return { status: "error", message, fieldErrors: {}, code };
}

/**
 * Desactiva o reactiva una cuenta familiar (RF-9, RF-14).
 * Al desactivar: `is_active = false`, bloqueo de Auth y sesiones invalidadas.
 * Al reactivar: se levanta el bloqueo y se conserva la matriz de permisos.
 */
export async function setUserActiveAction(
  _prevState: SetUserActiveState,
  formData: FormData,
): Promise<SetUserActiveState> {
  const guard = await requireAdmin();
  if (!guard.ok) {
    if (guard.reason === "unauthenticated") {
      redirect("/acceso");
    }
    const failure = mapGuardFailure(guard.reason);
    return errorState(failure.message, failure.code);
  }

  const parsed = setUserActiveSchema.safeParse({
    userId: formData.get("userId"),
    active: formData.get("active"),
  });

  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ??
      "El estado del usuario no es válido.";
    return errorState(message, "validation");
  }

  const { userId, active } = parsed.data;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return errorState(MENSAJE_ERROR_ADMIN);
  }

  let target: { id: string; is_admin: boolean; is_active: boolean } | null =
    null;
  try {
    const { data, error } = await admin
      .from("profiles")
      .select("id, is_admin, is_active")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      return errorState(MENSAJE_ERROR_ADMIN);
    }
    target =
      (data as { id: string; is_admin: boolean; is_active: boolean } | null) ??
      null;
  } catch {
    return errorState(MENSAJE_ERROR_ADMIN);
  }

  const rule = canSetUserActive({
    callerId: guard.userId,
    target,
    active,
  });
  if (!rule.ok) {
    const code = rule.reason === "not_found" ? "not_found" : "forbidden";
    return errorState(getTargetRuleMessage(rule.reason), code);
  }

  if (!active) {
    // Primero el flag en base de datos: el proxy, RLS y el guard bloquean de
    // inmediato aunque falle el paso siguiente en Auth.
    try {
      const { data, error } = await admin
        .from("profiles")
        .update({ is_active: false })
        .eq("id", userId)
        .select("id")
        .maybeSingle();

      if (error || !data) {
        return errorState(MENSAJE_ERROR_ADMIN);
      }
    } catch {
      return errorState(MENSAJE_ERROR_ADMIN);
    }

    try {
      const { error } = await admin.auth.admin.updateUserById(userId, {
        ban_duration: BAN_DURACION_DESACTIVADO,
      });
      if (error) {
        return errorState(MENSAJE_DESACTIVACION_INCOMPLETA);
      }
    } catch {
      return errorState(MENSAJE_DESACTIVACION_INCOMPLETA);
    }
  } else {
    try {
      const { error } = await admin.auth.admin.updateUserById(userId, {
        ban_duration: "none",
      });
      if (error) {
        return errorState(
          "No pudimos reactivar la cuenta en este momento. Inténtalo de nuevo.",
        );
      }
    } catch {
      return errorState(
        "No pudimos reactivar la cuenta en este momento. Inténtalo de nuevo.",
      );
    }

    try {
      const { data, error } = await admin
        .from("profiles")
        .update({ is_active: true })
        .eq("id", userId)
        .select("id")
        .maybeSingle();

      if (error || !data) {
        return errorState(
          "No pudimos reactivar la cuenta en este momento. Inténtalo de nuevo.",
        );
      }
    } catch {
      return errorState(
        "No pudimos reactivar la cuenta en este momento. Inténtalo de nuevo.",
      );
    }
  }

  try {
    revalidatePath("/hoy");
    revalidatePath("/admin/usuarios");
  } catch {
    // La interfaz refresca sus datos en la siguiente navegación.
  }

  return {
    status: "success",
    message: active
      ? "Usuario reactivado. Conserva sus permisos y podrá iniciar sesión con su contraseña."
      : "Usuario desactivado. Sus sesiones activas quedaron bloqueadas.",
    fieldErrors: {},
    updated: { userId, active },
  };
}
