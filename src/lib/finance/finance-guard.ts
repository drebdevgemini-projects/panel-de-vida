import { isNetworkAuthError } from "@/lib/auth/auth-errors";
import { createClient } from "@/lib/supabase/server";

export type FinanceGuardFailureReason =
  | "unauthenticated"
  | "forbidden"
  | "pending"
  | "error";

export type FinanceGuardResult =
  | {
      ok: true;
      userId: string;
      supabase: Awaited<ReturnType<typeof createClient>>;
    }
  | { ok: false; reason: FinanceGuardFailureReason };

type PerfilPropio = {
  is_active: boolean;
  must_change_password: boolean;
  is_admin: boolean;
};

/**
 * Valida en el servidor la sesión activa, el cambio de contraseña completado
 * y el nivel mínimo en el módulo Finanzas (`has_module_access` incluye Admin).
 * Devuelve el cliente de sesión para leer con RLS e invocar las RPCs
 * `security definer`.
 */
export async function requireFinanceAccess(
  min: "lector" | "editor" | "admin",
): Promise<FinanceGuardResult> {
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
      .select("is_active, must_change_password, is_admin")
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

  if (min === "admin") {
    let isAdmin = false;
    try {
      const { data, error } = await supabase.rpc("is_admin");
      if (error) {
        return { ok: false, reason: "error" };
      }
      isAdmin = data === true;
    } catch {
      return { ok: false, reason: "error" };
    }
    if (!isAdmin) {
      return { ok: false, reason: "forbidden" };
    }
    return { ok: true, userId, supabase };
  }

  let hasAccess: boolean | null = null;
  try {
    const { data, error } = await supabase.rpc("has_module_access", {
      p_module: "finanzas",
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
