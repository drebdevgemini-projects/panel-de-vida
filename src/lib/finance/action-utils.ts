import { revalidatePath } from "next/cache";

import {
  mapFinanceGuardFailure,
  mapFinanceValidationFieldErrors,
} from "./action-errors.ts";
import {
  MENSAJE_ERROR_FINANZAS,
  MENSAJE_SIN_PERMISO_FINANZAS,
  mapFinanceRpcError,
} from "./errors.ts";
import type { FinanceActionState } from "./errors.ts";
import type { FinanceGuardResult } from "./finance-guard.ts";
import { isValidUuid } from "./validators.ts";

export type FinanceGuardOutcome =
  | { ok: true; guard: Extract<FinanceGuardResult, { ok: true }> }
  | { ok: false; state: FinanceActionState };

export function resolveFinanceGuard(
  guard: FinanceGuardResult,
  options: { adminOnly?: boolean } = {},
): FinanceGuardOutcome {
  if (guard.ok) {
    return { ok: true, guard };
  }
  const failure = mapFinanceGuardFailure(guard.reason, {
    adminOnly: options.adminOnly === true,
  });
  return {
    ok: false,
    state: {
      status: "error",
      message: failure.message,
      fieldErrors: {},
      code: failure.code,
    },
  };
}

export function readOptionalUuidField(
  formData: FormData,
  key: string,
  message = "El identificador no es válido.",
):
  | { ok: true; value: string | null }
  | { ok: false; state: FinanceActionState } {
  const raw = formData.get(key);
  if (raw == null || raw === "") {
    return { ok: true, value: null };
  }
  if (typeof raw !== "string") {
    return {
      ok: false,
      state: {
        status: "error",
        message,
        fieldErrors: { [key]: message },
        code: "validation",
      },
    };
  }
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { ok: true, value: null };
  }
  if (!isValidUuid(trimmed)) {
    return {
      ok: false,
      state: {
        status: "error",
        message,
        fieldErrors: { [key]: message },
        code: "validation",
      },
    };
  }
  return { ok: true, value: trimmed };
}

export function readRequiredUuidField(
  formData: FormData,
  key: string,
  message = "El identificador no es válido.",
):
  | { ok: true; value: string }
  | { ok: false; state: FinanceActionState } {
  const result = readOptionalUuidField(formData, key, message);
  if (!result.ok) {
    return result;
  }
  if (result.value === null) {
    return {
      ok: false,
      state: {
        status: "error",
        message,
        fieldErrors: { [key]: message },
        code: "validation",
      },
    };
  }
  return { ok: true, value: result.value };
}

export function financeFieldErrorState(
  field: string,
  message: string,
): FinanceActionState {
  return {
    status: "error",
    message,
    fieldErrors: { [field]: message },
    code: "validation",
  };
}

export function readFinanceClientMutationId(formData: FormData):
  | { ok: true; value: string | null }
  | { ok: false; state: FinanceActionState } {
  return readOptionalUuidField(
    formData,
    "clientMutationId",
    "El identificador de la operación no es válido.",
  );
}

export function financeValidationErrorState(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>,
): FinanceActionState {
  return {
    status: "error",
    message: issues[0]?.message ?? "Revisa los datos enviados.",
    fieldErrors: mapFinanceValidationFieldErrors(issues),
    code: "validation",
  };
}

export function financeRpcErrorState(error: unknown): FinanceActionState {
  if (error && typeof error === "object") {
    const code = (error as { code?: unknown }).code;
    if (code === "42501" || code === "insufficient_privilege") {
      return {
        status: "error",
        message: MENSAJE_SIN_PERMISO_FINANZAS,
        fieldErrors: {},
        code: "forbidden",
      };
    }
  }
  const mapped = mapFinanceRpcError(
    error as { message?: unknown; details?: unknown } | null | undefined,
  );
  return {
    status: "error",
    message: mapped.message,
    fieldErrors: {},
    code: mapped.code,
  };
}

export function financeServerErrorState(): FinanceActionState {
  return {
    status: "error",
    message: MENSAJE_ERROR_FINANZAS,
    fieldErrors: {},
    code: "server",
  };
}

export function financeSuccessState(
  message: string,
  extra: Partial<FinanceActionState> = {},
): FinanceActionState {
  return {
    status: "success",
    message,
    fieldErrors: {},
    ...extra,
  };
}

export function revalidateFinancePaths(extraPaths: readonly string[] = []): void {
  const paths = new Set([
    "/finanzas",
    "/finanzas/categorias",
    "/finanzas/presupuesto",
    "/finanzas/movimientos",
    "/finanzas/cuentas",
    "/finanzas/deudas",
    "/finanzas/cierre",
    "/finanzas/reportes",
    "/hoy",
    ...extraPaths,
  ]);
  for (const path of paths) {
    try {
      revalidatePath(path);
    } catch {
      // La siguiente navegación obtendrá datos frescos.
    }
  }
}
