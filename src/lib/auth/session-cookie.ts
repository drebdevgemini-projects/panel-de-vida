/**
 * Control de sesión recordada en el dispositivo (RF-1, RF-4).
 * Si el usuario desmarca "Mantener sesión iniciada", las cookies de Auth
 * se emiten sin Max-Age/Expires y se marca la sesión como temporal para
 * que el proxy no las vuelva persistentes al refrescar el token.
 */

export const SESION_TEMPORAL_COOKIE = "pv-sesion-temporal";

type CookieOptionsLike = {
  maxAge?: number;
  expires?: Date | number;
};

/**
 * Quita Max-Age y Expires para que la cookie viva solo hasta cerrar el
 * navegador. Las cookies que se eliminan (`maxAge: 0`) se dejan intactas.
 */
export function toSessionCookieOptions<T extends CookieOptionsLike>(
  options: T,
): T {
  if (options.maxAge === 0) {
    return options;
  }

  const next = { ...options };
  delete next.maxAge;
  delete next.expires;
  return next;
}

export function isSupabaseAuthCookieName(name: string): boolean {
  return name.startsWith("sb-") && name.includes("-auth-token");
}
