import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { toSessionCookieOptions } from "@/lib/auth/session-cookie";

type CreateClientOptions = {
  /** Si es `false`, las cookies de Auth viven solo hasta cerrar el navegador. */
  rememberSession?: boolean;
};

export async function createClient(options: CreateClientOptions = {}) {
  const { rememberSession = true } = options;
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Faltan las variables de entorno de Supabase.");
  }

  return createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options: cookieOptions }) =>
            cookieStore.set(
              name,
              value,
              rememberSession
                ? cookieOptions
                : toSessionCookieOptions(cookieOptions),
            ),
          );
        } catch {
          // Los Server Components no pueden escribir cookies;
          // el proxy refresca la sesión en cada navegación.
        }
      },
    },
  });
}
