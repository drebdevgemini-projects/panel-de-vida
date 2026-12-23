import { isNetworkAuthError } from "@/lib/auth/auth-errors";
import type { AdminGuardFailureReason } from "@/lib/admin/admin-errors";
import { createClient } from "@/lib/supabase/server";

export type AdminGuardResult =
  | { ok: true; userId: string }
  | { ok: false; reason: AdminGuardFailureReason };

type PerfilPropio = {
  is_active: boolean;
  must_change_password: boolean;
};

/**
 * Valida en el servidor que quien invoca una acción de administración tiene
 * una sesión real y activa con rol administrador.
 *
 * No usa `service_role`: primero verifica `auth.getUser()` contra Auth y
 * luego `public.is_admin()` en Postgres. Solo si devuelve `ok: true` la
 * acción puede crear el cliente administrador.
 */
export async function requireAdmin(): Promise<AdminGuardResult> {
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
    const status =
      authError && typeof authError === "object"
        ? (authError as { status?: unknown }).status
        : undefined;
    if (typeof status === "number" && status >= 500) {
      return { ok: false, reason: "error" };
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

  let isAdmin: boolean | null = null;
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

  if (profile.must_change_password) {
    return { ok: false, reason: "pending" };
  }

  return { ok: true, userId };
}
