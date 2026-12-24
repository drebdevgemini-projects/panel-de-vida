/**
 * Mensajes claros para el cambio de contraseña (RF-15).
 * Nunca se exponen errores crudos del servidor en la interfaz.
 */

import {
  isNetworkAuthError,
  MENSAJE_CUENTA_DESACTIVADA,
  MENSAJE_DEMASIADOS_INTENTOS,
  MENSAJE_SIN_CONEXION,
} from "./auth-errors.ts";

export const MENSAJE_TEMPORAL_INCORRECTA =
  "La contraseña temporal no es correcta.";

export const MENSAJE_ACTUAL_INCORRECTA =
  "La contraseña actual no es correcta.";

export const MENSAJE_CLAVE_IGUAL_A_TEMPORAL =
  "La nueva contraseña debe ser distinta a la temporal.";

export const MENSAJE_CLAVE_IGUAL_A_ACTUAL =
  "La nueva contraseña debe ser distinta a la actual.";

export const MENSAJE_CLAVE_ACTUALIZADA =
  "Contraseña actualizada. Tu sesión sigue abierta en este dispositivo.";

export const MENSAJE_CLAVE_DEBIL =
  "La nueva contraseña no cumple los requisitos de seguridad. Usa al menos 8 caracteres.";

export const MENSAJE_ERROR_CAMBIO_CLAVE =
  "No pudimos actualizar tu contraseña en este momento. Inténtalo de nuevo en unos minutos.";

type ErrorLike = {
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
    message: typeof source.message === "string" ? source.message : undefined,
    status: typeof source.status === "number" ? source.status : undefined,
    code: typeof source.code === "string" ? source.code : undefined,
  };
}

function isRateLimited(error: unknown): boolean {
  const { status, code } = toErrorLike(error);
  return status === 429 || code === "over_request_rate_limit";
}

function isBanned(error: unknown): boolean {
  const { code } = toErrorLike(error);
  return code === "user_banned";
}

export type CurrentPasswordError = {
  currentPassword?: string;
  message: string | null;
};

/** Error al verificar la contraseña actual contra Supabase Auth. */
export function mapCurrentPasswordError(
  error: unknown,
  incorrectMessage: string = MENSAJE_TEMPORAL_INCORRECTA,
): CurrentPasswordError {
  if (isBanned(error)) {
    return { message: MENSAJE_CUENTA_DESACTIVADA };
  }

  if (isNetworkAuthError(error)) {
    return { message: MENSAJE_SIN_CONEXION };
  }

  if (isRateLimited(error)) {
    return { message: MENSAJE_DEMASIADOS_INTENTOS };
  }

  const { status, code } = toErrorLike(error);
  const esCredencialInvalida =
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 422 ||
    code === "invalid_credentials" ||
    code === "invalid_grant" ||
    code === "user_not_found" ||
    code === "email_not_confirmed";

  if (esCredencialInvalida) {
    return { currentPassword: incorrectMessage, message: null };
  }

  return { message: MENSAJE_ERROR_CAMBIO_CLAVE };
}

export type NewPasswordError = {
  newPassword?: string;
  message: string | null;
};

/** Error al guardar la nueva contraseña en Supabase Auth. */
export function mapNewPasswordError(
  error: unknown,
  sameAsCurrentMessage: string = MENSAJE_CLAVE_IGUAL_A_TEMPORAL,
): NewPasswordError {
  const { code, message } = toErrorLike(error);

  if (code === "same_password") {
    return { newPassword: sameAsCurrentMessage, message: null };
  }

  if (
    code === "weak_password" ||
    (message !== undefined && /password should be|weak password/i.test(message))
  ) {
    return { newPassword: MENSAJE_CLAVE_DEBIL, message: null };
  }

  if (isNetworkAuthError(error)) {
    return { message: MENSAJE_SIN_CONEXION };
  }

  if (isRateLimited(error)) {
    return { message: MENSAJE_DEMASIADOS_INTENTOS };
  }

  if (isBanned(error)) {
    return { message: MENSAJE_CUENTA_DESACTIVADA };
  }

  return { message: MENSAJE_ERROR_CAMBIO_CLAVE };
}
