import { createClient } from "@supabase/supabase-js";

/**
 * Cliente de Supabase con la clave secreta del servidor (`service_role`).
 * Omite RLS, así que solo debe usarse después de validar la operación en el
 * servidor (rol `is_admin()` o la propia sesión ya verificada).
 * Nunca lo importes desde componentes de cliente.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("El cliente administrador solo puede usarse en el servidor.");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      "Faltan las variables de entorno de Supabase para el cliente administrador.",
    );
  }

  return createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
