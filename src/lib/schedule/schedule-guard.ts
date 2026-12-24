import { isNetworkAuthError } from "@/lib/auth/auth-errors";
import { createClient } from "@/lib/supabase/server";

import type { ScheduleGuardFailureReason } from "./action-errors.ts";

export type ScheduleGuardResult =
  | {
      ok: true;
      userId: string;
      supabase: Awaited<ReturnType<typeof createClient>>;
    }
  | { ok: false; reason: ScheduleGuardFailureReason };

type PerfilPropio = {
  is_active: boolean;
  must_change_password: boolean;
};

/**
 * Valida en el servidor la sesión activa, el cambio de contraseña completado
 * y el nivel mínimo en el módulo Horario (`has_module_access` incluye Admin).
 * Devuelve el cliente de sesión para invocar las RPCs `security definer`.
 */
export async function requireScheduleAccess(
  min: "lector" | "editor",
): Promise<ScheduleGuardResult> {
  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return { ok: false, reason: "error" };
  }

  let userId: string | null = null;
  let authError: unknown = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
    authError = error;
  } catch (error) {
    authError = error;
  }

  if (authError && isNetworkAuthError(authError)) {
    return { ok: false, reason: "error" };
  }

  if (!userId) {
    if (authError && typeof authError === "object") {
      const status = (authError as { status?: unknown }).status;
      if (typeof status === "number" && status >= 500) {
        return { ok: false, reason: "error" };
      }
    }
    return { ok: false, reason: "unauthenticated" };
  }

  let profile: PerfilPropio | null = null;
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("is_active, must_change_password")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      return { ok: false, reason: "error" };
    }
    profile = (data as PerfilPropio | null) ?? null;
  } catch {
    return { ok: false, reason: "error" };
  }

  if (!profile || !profile.is_active) {
    return { ok: false, reason: "forbidden" };
  }
  if (profile.must_change_password) {
    return { ok: false, reason: "pending" };
  }

  let hasAccess: boolean | null = null;
  try {
    const { data, error } = await supabase.rpc("has_module_access", {
      p_module: "horario",
      p_min: min,
    });
    if (error) {
      return { ok: false, reason: "error" };
    }
    hasAccess = data === true;
  } catch {
    return { ok: false, reason: "error" };
  }

  if (!hasAccess) {
    return { ok: false, reason: "forbidden" };
  }

  return { ok: true, userId, supabase };
}
