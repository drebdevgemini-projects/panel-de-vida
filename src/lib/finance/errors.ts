/**
 * Mensajes y mapeo de errores de Finanzas. Nunca se exponen errores crudos.
 */

export type FinanceErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "pending"
  | "not_found"
  | "conflict"
  | "validation"
  | "server";

export type FinanceFieldErrors = Record<string, string>;

export type FinanceActionResult =
  | {
      ok: true;
      message: string;
      entityId?: string;
      nextMonth?: string;
    }
  | {
      ok: false;
      code: FinanceErrorCode;
      message: string;
      fieldErrors?: FinanceFieldErrors;
    };

export const MENSAJE_SESION_EXPIRADA_FINANZAS =
  "Tu sesión expiró. Inicia sesión de nuevo para continuar.";

export type FinanceActionState = {
  status: "idle" | "error" | "success" | "queued";
  message: string | null;
  fieldErrors: FinanceFieldErrors;
  code?: FinanceErrorCode;
  entityId?: string;
  /** Resultado de cierre: mes siguiente abierto. */
  nextMonth?: string;
  /** Identificador de mutación para reintentos idempotentes. */
  clientMutationId?: string;
  /** payload opcional para encolar sin conexión desde el cliente. */
  queueOperation?: string;
  queuePayload?: Record<string, unknown>;
};

export const INITIAL_FINANCE_ACTION_STATE: FinanceActionState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};

export const MENSAJE_ERROR_FINANZAS =
  "No pudimos completar la operación financiera. Inténtalo de nuevo.";

export const MENSAJE_SIN_PERMISO_FINANZAS =
  "No tienes permiso para modificar las Finanzas del hogar.";

export const MENSAJE_SOLO_ADMIN_CIERRE =
  "Solo el administrador puede cerrar el mes.";

export const MENSAJE_SESION_PENDIENTE_FINANZAS =
  "Debes cambiar tu contraseña temporal antes de continuar.";

export const MENSAJE_MES_CERRADO =
  "El mes está cerrado y no admite cambios.";
export const MENSAJE_MES_YA_CERRADO = "Este mes ya está cerrado.";
export const MENSAJE_MES_NO_EXISTE = "El mes seleccionado no existe.";
export const MENSAJE_DATOS_INVALIDOS = "Los datos enviados no son válidos.";
export const MENSAJE_CATEGORIA_INVALIDA =
  "La categoría no es válida, está archivada o ya existe.";
export const MENSAJE_CATEGORIA_RESERVADA =
  "Imprevistos y Ahorro son categorías reservadas y no se pueden modificar.";
export const MENSAJE_CATEGORIA_EN_USO =
  "La categoría tiene presupuesto o movimientos activos en el mes abierto; no se puede archivar.";
export const MENSAJE_CUENTA_INVALIDA =
  "La cuenta o ahorro no es válida o está archivada.";
export const MENSAJE_DEUDA_INVALIDA = "La deuda no es válida.";
export const MENSAJE_DEUDA_SALDADA =
  "La deuda ya está saldada y no admite nuevos pagos.";
export const MENSAJE_AJUSTE_INVALIDO =
  "El ajuste debe indicar un mes cerrado anterior.";
export const MENSAJE_MOVIMIENTO_ANULADO =
  "El movimiento está anulado y no se puede cambiar.";
export const MENSAJE_MOVIMIENTO_NO_EXISTE =
  "El movimiento ya no está disponible.";
export const MENSAJE_SIN_MES_ANTERIOR =
  "No hay un mes anterior para copiar el presupuesto.";
export const MENSAJE_FECHA_CIERRE_INVALIDA =
  "La fecha de cierre debe estar dentro del mes y no puede ser futura.";
export const MENSAJE_MES_SIGUIENTE_EXISTE = "El mes siguiente ya existe.";
export const MENSAJE_ID_DUPLICADO =
  "El identificador ya está registrado; reintenta la operación.";
export const MENSAJE_CONFLICTO_IDEMPOTENCIA =
  "Esta operación ya se usó con otro contenido.";
export const MENSAJE_REGISTRO_INMUTABLE =
  "Este registro es inmutable y no se puede cambiar.";
export const MENSAJE_SIN_CONEXION_CIERRE =
  "Necesitas conexión a internet para cerrar el mes. Puedes consultar el resumen sin conexión.";
export const MENSAJE_SIN_CONEXION_ESCRITURA =
  "Estás sin conexión. Guarda el cambio para sincronizarlo cuando vuelva internet.";

type RpcErrorLike = { message?: unknown; details?: unknown } | null | undefined;

export interface FinanceRpcErrorMapping {
  key: string;
  message: string;
  code: FinanceErrorCode;
}

const RPC_ERROR_MAP: ReadonlyArray<[string, Omit<FinanceRpcErrorMapping, "key">]> = [
  ["finance_forbidden", { message: MENSAJE_SIN_PERMISO_FINANZAS, code: "forbidden" }],
  ["finance_month_closed", { message: MENSAJE_MES_CERRADO, code: "conflict" }],
  ["finance_month_already_closed", { message: MENSAJE_MES_YA_CERRADO, code: "conflict" }],
  ["finance_month_not_found", { message: MENSAJE_MES_NO_EXISTE, code: "not_found" }],
  ["finance_invalid_payload", { message: MENSAJE_DATOS_INVALIDOS, code: "validation" }],
  ["finance_category_reserved", { message: MENSAJE_CATEGORIA_RESERVADA, code: "validation" }],
  ["finance_category_in_use", { message: MENSAJE_CATEGORIA_EN_USO, code: "conflict" }],
  ["finance_category_invalid", { message: MENSAJE_CATEGORIA_INVALIDA, code: "validation" }],
  ["finance_account_invalid", { message: MENSAJE_CUENTA_INVALIDA, code: "validation" }],
  ["finance_debt_paid", { message: MENSAJE_DEUDA_SALDADA, code: "validation" }],
  ["finance_debt_invalid", { message: MENSAJE_DEUDA_INVALIDA, code: "validation" }],
  ["finance_adjustment_invalid", { message: MENSAJE_AJUSTE_INVALIDO, code: "validation" }],
  ["finance_movement_voided", { message: MENSAJE_MOVIMIENTO_ANULADO, code: "conflict" }],
  ["finance_movement_not_found", { message: MENSAJE_MOVIMIENTO_NO_EXISTE, code: "not_found" }],
  ["finance_no_previous_month", { message: MENSAJE_SIN_MES_ANTERIOR, code: "not_found" }],
  ["finance_close_date_invalid", { message: MENSAJE_FECHA_CIERRE_INVALIDA, code: "validation" }],
  ["finance_next_month_exists", { message: MENSAJE_MES_SIGUIENTE_EXISTE, code: "conflict" }],
  ["finance_duplicate_id", { message: MENSAJE_ID_DUPLICADO, code: "conflict" }],
  ["finance_idempotency_conflict", { message: MENSAJE_CONFLICTO_IDEMPOTENCIA, code: "conflict" }],
  ["finance_immutable_record", { message: MENSAJE_REGISTRO_INMUTABLE, code: "conflict" }],
];

export function getFinanceRpcErrorKey(error: RpcErrorLike): string | null {
  if (!error) {
    return null;
  }
  const text = [error.message, error.details]
    .filter((part): part is string => typeof part === "string")
    .join(" ");
  for (const [key] of RPC_ERROR_MAP) {
    if (text.includes(key)) {
      return key;
    }
  }
  return null;
}

export function mapFinanceRpcError(
  error: RpcErrorLike,
  fallback: Omit<FinanceRpcErrorMapping, "key"> = {
    message: MENSAJE_ERROR_FINANZAS,
    code: "server",
  },
): FinanceRpcErrorMapping {
  const key = getFinanceRpcErrorKey(error);
  if (!key) {
    return { key: "unknown", ...fallback };
  }
  const mapping = RPC_ERROR_MAP.find(([candidate]) => candidate === key)![1];
  return { key, ...mapping };
}
