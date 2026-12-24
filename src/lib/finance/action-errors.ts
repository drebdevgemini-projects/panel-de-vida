import {
  MENSAJE_ERROR_FINANZAS,
  MENSAJE_SESION_EXPIRADA_FINANZAS,
  MENSAJE_SESION_PENDIENTE_FINANZAS,
  MENSAJE_SIN_PERMISO_FINANZAS,
  MENSAJE_SOLO_ADMIN_CIERRE,
  mapFinanceRpcError,
  type FinanceErrorCode,
  type FinanceFieldErrors,
  type FinanceRpcErrorMapping,
} from "./errors.ts";
import type { FinanceGuardFailureReason } from "./finance-guard.ts";

export function mapFinanceGuardFailure(
  reason: FinanceGuardFailureReason,
  options: { adminOnly: boolean },
): { message: string; code: FinanceErrorCode } {
  if (reason === "unauthenticated") {
    return { message: MENSAJE_SESION_EXPIRADA_FINANZAS, code: "unauthenticated" };
  }
  if (reason === "error") {
    return { message: MENSAJE_ERROR_FINANZAS, code: "server" };
  }
  if (reason === "pending") {
    return { message: MENSAJE_SESION_PENDIENTE_FINANZAS, code: "pending" };
  }
  return {
    message: options.adminOnly
      ? MENSAJE_SOLO_ADMIN_CIERRE
      : MENSAJE_SIN_PERMISO_FINANZAS,
    code: "forbidden",
  };
}

export function mapFinanceValidationFieldErrors(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>,
): FinanceFieldErrors {
  const fieldErrors: FinanceFieldErrors = {};
  for (const issue of issues) {
    if (issue.path.length === 0) {
      fieldErrors.general ??= issue.message;
      continue;
    }
    const segments = issue.path.map(String);
    const fullKey = segments.join(".");
    fieldErrors[fullKey] ??= issue.message;
    fieldErrors[segments[0]] ??= issue.message;
  }
  return fieldErrors;
}

export function mapFinanceRpcErrorToState(
  error: Parameters<typeof mapFinanceRpcError>[0],
): FinanceRpcErrorMapping {
  return mapFinanceRpcError(error);
}
