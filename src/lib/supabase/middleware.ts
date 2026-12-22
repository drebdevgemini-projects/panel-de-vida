import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import {
  SESION_TEMPORAL_COOKIE,
  toSessionCookieOptions,
} from "@/lib/auth/session-cookie";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Faltan las variables de entorno de Supabase.");
  }

  const sesionTemporal =
    request.cookies.get(SESION_TEMPORAL_COOKIE)?.value === "1";

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(
            name,
            value,
            sesionTemporal ? toSessionCookieOptions(options) : options,
          ),
        );
      },
    },
  });

  // Valida y refresca el token de sesión. No ejecutar código entre
  // createServerClient y getClaims().
  const { data } = await supabase.auth.getClaims();
  const claimsSub = data?.claims?.sub;
  const userId = typeof claimsSub === "string" ? claimsSub : null;

  return {
    supabase,
    userId,
    // Getter para incluir cookies escritas después (p. ej. al cerrar sesión).
    getResponse: () => supabaseResponse,
  };
}
