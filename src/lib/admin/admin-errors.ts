/**
 * Mensajes y mapeo de errores de las acciones de administración
 * (RF-5 a RF-9, RF-14). Nunca se exponen errores crudos del servidor.
 */

import {
  isNetworkAuthError,
  MENSAJE_DEMASIADOS_INTENTOS,
} from "../auth/auth-errors.ts";
import type {
  AdminErrorCode,
  CreateUserFieldErrors,
  ResetPasswordFieldErrors,
} from "./admin-state.ts";

export type AdminGuardFailureReason =
  | "unauthenticated"
  | "forbidden"
  | "pending"
  | "error";

export const MENSAJE_SIN_PERMISO_ADMIN =
  "No tienes permiso para realizar esta acción.";

export const MENSAJE_CAMBIO_CLAVE_PENDIENTE =
  "Debes cambiar tu contraseña temporal antes de continuar.";

export const MENSAJE_ERROR_ADMIN =
  "No pudimos completar la operación. Inténtalo de nuevo en unos minutos.";

export const MENSAJE_USUARIO_NO_ENCONTRADO = "No encontramos a ese usuario.";

export const MENSAJE_ADMIN_FIJO =
  "La cuenta de administrador es fija; no se puede modificar desde aquí.";

export const MENSAJE_NO_AUTODESACTIVAR =
  "No puedes desactivar tu propia cuenta de administrador.";

export const MENSAJE_CORREO_DUPLICADO =
  "Ya existe una cuenta con ese correo o alias. Si está desactivada, reactívala; si no, elige otro.";

export const MENSAJE_CLAVE_TEMPORAL_DEBIL =
  "La contraseña temporal no cumple los requisitos de seguridad. Usa al menos 8 caracteres.";

export const MENSAJE_CLAVE_TEMPORAL_IGUAL =
  "La nueva contraseña temporal debe ser distinta a la actual.";

export const MENSAJE_SIN_CONEXION_ADMIN =
  "Se necesita conexión a internet para completar esta operación. Revisa tu conexión e inténtalo de nuevo.";

export const MENSAJE_DESACTIVACION_INCOMPLETA =
  "El usuario quedó desactivado en el panel, pero no pudimos cerrar todas sus sesiones. Inténtalo de nuevo para completarlo.";

type ErrorLike = {
  name?: string;
  message?: string;
  status?: number;
  code?: string;
  details?: string;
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
    details: typeof source.details === "string" ? source.details : undefined,
  };
}

const DUPLICATE_CODES = new Set([
  "email_exists",
  "user_already_exists",
  "duplicate",
  "23505",
]);

export function isDuplicateUserError(error: unknown): boolean {
  const { code, message, details } = toErrorLike(error);
  if (code !== undefined && DUPLICATE_CODES.has(code)) {
    return true;
  }

  const text = `${message ?? ""} ${details ?? ""}`;
  return /already (been )?registered|already exists|duplicate key/i.test(text);
}

export function isWeakPasswordError(error: unknown): boolean {
  const { code, message } = toErrorLike(error);
  if (code === "weak_password") {
    return true;
  }
  return (
    message !== undefined &&
    /password should be|weak password|password is too weak/i.test(message)
  );
}

export function isSamePasswordError(error: unknown): boolean {
  return toErrorLike(error).code === "same_password";
}

export function isUserNotFoundError(error: unknown): boolean {
  const { code, message, status } = toErrorLike(error);
  if (code === "user_not_found" || status === 404) {
    return true;
  }
  return message !== undefined && /user not found/i.test(message);
}

function isRateLimited(error: unknown): boolean {
  const { code, status } = toErrorLike(error);
  return code === "over_request_rate_limit" || status === 429;
}

export type CreateUserErrorMapping = {
  message: string | null;
  fieldErrors: CreateUserFieldErrors;
  code: AdminErrorCode;
};

export function mapCreateUserError(error: unknown): CreateUserErrorMapping {
  if (isDuplicateUserError(error)) {
    return {
      message: null,
      fieldErrors: { email: MENSAJE_CORREO_DUPLICADO },
      code: "conflict",
    };
  }

  if (isWeakPasswordError(error)) {
    return {
      message: null,
      fieldErrors: { temporaryPassword: MENSAJE_CLAVE_TEMPORAL_DEBIL },
      code: "validation",
    };
  }

  if (isNetworkAuthError(error)) {
    return {
      message: MENSAJE_SIN_CONEXION_ADMIN,
      fieldErrors: {},
      code: "server",
    };
  }

  if (isRateLimited(error)) {
    return {
      message: MENSAJE_DEMASIADOS_INTENTOS,
      fieldErrors: {},
      code: "server",
    };
  }

  return {
    message: MENSAJE_ERROR_ADMIN,
    fieldErrors: {},
    code: "server",
  };
}

export type ResetPasswordErrorMapping = {
  message: string | null;
  fieldErrors: ResetPasswordFieldErrors;
  code: AdminErrorCode;
};

export function mapResetPasswordError(
  error: unknown,
): ResetPasswordErrorMapping {
  if (isUserNotFoundError(error)) {
    return {
      message: MENSAJE_USUARIO_NO_ENCONTRADO,
      fieldErrors: {},
      code: "not_found",
    };
  }

  if (isWeakPasswordError(error)) {
    return {
      message: null,
      fieldErrors: { temporaryPassword: MENSAJE_CLAVE_TEMPORAL_DEBIL },
      code: "validation",
    };
  }

  if (isSamePasswordError(error)) {
    return {
      message: null,
      fieldErrors: { temporaryPassword: MENSAJE_CLAVE_TEMPORAL_IGUAL },
      code: "validation",
    };
  }

  if (isNetworkAuthError(error)) {
    return {
      message: MENSAJE_SIN_CONEXION_ADMIN,
      fieldErrors: {},
      code: "server",
    };
  }

  if (isRateLimited(error)) {
    return {
      message: MENSAJE_DEMASIADOS_INTENTOS,
      fieldErrors: {},
      code: "server",
    };
  }

  return {
    message: MENSAJE_ERROR_ADMIN,
    fieldErrors: {},
    code: "server",
  };
}

export function mapGuardFailure(
  reason: Exclude<AdminGuardFailureReason, "unauthenticated">,
): { message: string; code: AdminErrorCode } {
  if (reason === "error") {
    return { message: MENSAJE_ERROR_ADMIN, code: "server" };
  }
  if (reason === "pending") {
    return { message: MENSAJE_CAMBIO_CLAVE_PENDIENTE, code: "forbidden" };
  }
  return { message: MENSAJE_SIN_PERMISO_ADMIN, code: "forbidden" };
}
