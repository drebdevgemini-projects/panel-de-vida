"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  mapLoginError,
  MENSAJE_CUENTA_DESACTIVADA,
} from "@/lib/auth/auth-errors";
import type { LoginFieldErrors, LoginState } from "@/lib/auth/login-state";
import {
  SESION_TEMPORAL_COOKIE,
} from "@/lib/auth/session-cookie";
import { createClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validators/auth";

type PerfilSesion = {
  is_active: boolean;
  must_change_password: boolean;
};

export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const rawEmail = formData.get("email");
  const emailValue = typeof rawEmail === "string" ? rawEmail : "";
  const remember = formData.get("remember") === "on";

  const parsed = loginSchema.safeParse({
    email: rawEmail,
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const fieldErrors: LoginFieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (field === "email" && !fieldErrors.email) {
        fieldErrors.email = issue.message;
      }
      if (field === "password" && !fieldErrors.password) {
        fieldErrors.password = issue.message;
      }
    }
    return {
      status: "error",
      message: null,
      fieldErrors,
      email: emailValue,
    };
  }

  const { email, password } = parsed.data;

  let userId: string | null = null;
  let authError: unknown = null;
  let supabase: Awaited<ReturnType<typeof createClient>> | null = null;

  try {
    supabase = await createClient({ rememberSession: remember });
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    userId = data.user?.id ?? null;
    authError = error;
  } catch (error) {
    authError = error;
  }

  if (!supabase || authError || !userId) {
    return {
      status: "error",
      message: mapLoginError(authError),
      fieldErrors: {},
      email,
    };
  }

  let profile: PerfilSesion | null = null;
  let profileError: unknown = null;
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("is_active, must_change_password")
      .eq("id", userId)
      .maybeSingle();
    profile = (data as PerfilSesion | null) ?? null;
    profileError = error;
  } catch (error) {
    profileError = error;
  }

  const cookieStore = await cookies();

  if (!profile || !profile.is_active) {
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // La sesión local se limpia igualmente con las cookies de abajo.
    }
    cookieStore.set(SESION_TEMPORAL_COOKIE, "", { path: "/", maxAge: 0 });

    return {
      status: "error",
      message:
        profile && !profile.is_active
          ? MENSAJE_CUENTA_DESACTIVADA
          : mapLoginError(profileError),
      fieldErrors: {},
      email,
    };
  }

  if (remember) {
    cookieStore.set(SESION_TEMPORAL_COOKIE, "", { path: "/", maxAge: 0 });
  } else {
    cookieStore.set(SESION_TEMPORAL_COOKIE, "1", {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
    });
  }

  redirect(profile.must_change_password ? "/cambiar-clave" : "/hoy");
}
