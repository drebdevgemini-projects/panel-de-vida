/**
 * Mensajes de error de inicio de sesión (RF-2).
 * Las credenciales inválidas siempre devuelven el mismo mensaje genérico:
 * nunca se revela si el correo o alias existe.
 */

export const MENSAJE_CREDENCIALES_INVALIDAS =
  "Correo o contraseña incorrectos. Revisa tus datos e inténtalo de nuevo.";

export const MENSAJE_SIN_CONEXION =
  "Se necesita conexión a internet para iniciar sesión. Revisa tu conexión e inténtalo de nuevo.";

export const MENSAJE_DEMASIADOS_INTENTOS =
  "Demasiados intentos por ahora. Espera unos minutos e inténtalo de nuevo.";

export const MENSAJE_CUENTA_DESACTIVADA =
  "Tu cuenta está desactivada. Contacta al administrador del hogar para reactivarla.";

export const MENSAJE_ERROR_INESPERADO =
  "No pudimos iniciar sesión en este momento. Inténtalo de nuevo en unos minutos.";

type ErrorLike = {
  name?: string;
  message?: string;
  status?: number;
  code?: string;
};

function toErrorLike(error: unknown): ErrorLike {
  if (!error || typeof error !== "object") {
    return {};
  }

  const source = error as Record<string, unknown>;
  return {
    name: typeof source.name === "string" ? source.name : undefined,
    message: typeof source.message === "string" ? source.message : undefined,
    status: typeof source.status === "number" ? source.status : undefined,
    code: typeof source.code === "string" ? source.code : undefined,
  };
}

const NETWORK_MESSAGE_PATTERN =
  /failed to fetch|fetch failed|load failed|networkerror|\bnetwork\b|econn|enotfound|etimedout|socket|timed out|timeout/i;

const INVALID_CREDENTIAL_CODES = new Set([
  "invalid_credentials",
  "invalid_grant",
  "invalid_login_credentials",
  "user_not_found",
  "email_not_confirmed",
  "email_address_not_authorized",
]);

export function isNetworkAuthError(error: unknown): boolean {
  const { name, message, status } = toErrorLike(error);
  return (
    name === "AuthRetryableFetchError" ||
    status === 0 ||
    status === 408 ||
    status === 504 ||
    (message !== undefined && NETWORK_MESSAGE_PATTERN.test(message))
  );
}

export function mapLoginError(error: unknown): string {
  const { status, code } = toErrorLike(error);

  if (code === "user_banned") {
    return MENSAJE_CUENTA_DESACTIVADA;
  }

  if (isNetworkAuthError(error)) {
    return MENSAJE_SIN_CONEXION;
  }

  if (status === 429 || code === "over_request_rate_limit") {
    return MENSAJE_DEMASIADOS_INTENTOS;
  }

  if (
    (code !== undefined && INVALID_CREDENTIAL_CODES.has(code)) ||
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 422
  ) {
    return MENSAJE_CREDENCIALES_INVALIDAS;
  }

  return MENSAJE_ERROR_INESPERADO;
}
