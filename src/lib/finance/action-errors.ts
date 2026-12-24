import type { AdminGuardFailureReason } from "@/lib/admin/admin-errors";
import {
  mapFinanceRpcError,
  MENSAJE_ERROR_FINANZAS,
  MENSAJE_SESION_PENDIENTE_FINANZAS,
  MENSAJE_SIN_PERMISO_FINANZAS,
  MENSAJE_SOLO_ADMIN_CIERRE,
  type FinanceErrorCode,
  type FinanceFieldErrors,
  type FinanceRpcErrorMapping,
} from "./errors.ts";

export function mapFinanceGuardFailure(
  reason: Exclude<AdminGuardFailureReason, "unauthenticated">,
  options: { adminOnly: boolean },
): { message: string; code: FinanceErrorCode } {
  if (reason === "error") {
    return { message: MENSAJE_ERROR_FINANZAS, code: "server" };
  }
  if (reason === "pending") {
    return { message: MENSAJE_SESION_PENDIENTE_FINANZAS, code: "forbidden" };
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
