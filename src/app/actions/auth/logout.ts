"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  isSupabaseAuthCookieName,
  SESION_TEMPORAL_COOKIE,
} from "@/lib/auth/session-cookie";
import { createClient } from "@/lib/supabase/server";

/**
 * Cierra la sesión solo en este dispositivo (RF-4) y elimina las cookies
 * locales aunque falle la llamada al servidor de Auth.
 */
export async function logoutAction(): Promise<void> {
  const supabase = await createClient();

  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // La limpieza explícita de cookies de abajo invalida la sesión local.
  }

  const cookieStore = await cookies();
  for (const cookie of cookieStore.getAll()) {
    if (isSupabaseAuthCookieName(cookie.name)) {
      cookieStore.set(cookie.name, "", { path: "/", maxAge: 0 });
    }
  }
  cookieStore.set(SESION_TEMPORAL_COOKIE, "", { path: "/", maxAge: 0 });

  redirect("/acceso");
}
