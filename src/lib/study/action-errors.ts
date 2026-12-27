import type { AdminGuardFailureReason } from "@/lib/admin/admin-errors";
import { MENSAJE_JW_PERMANECE, MENSAJE_JW_SOLO_PRIMERAS } from "./plan.ts";
import {
  MENSAJE_ERROR_ESTUDIO,
  MENSAJE_FECHA_FUERA_SEMANA,
  MENSAJE_HORA_FIN_ANTERIOR,
  MENSAJE_HORA_FIN_SIN_INICIO,
  MENSAJE_PLAN_CON_SESIONES,
  MENSAJE_PLAN_NO_ENCONTRADO,
  MENSAJE_RESPONSABLE_INVALIDO,
  MENSAJE_SEMANA_CON_SESION,
  MENSAJE_SEMANA_NO_ENCONTRADA,
  MENSAJE_SEMANA_YA_ARMADA,
  MENSAJE_SESION_ARCHIVADA,
  MENSAJE_SESION_NO_ENCONTRADA,
  MENSAJE_SESION_PENDIENTE,
  MENSAJE_SESION_SEMANA_DISTINTA,
  MENSAJE_SIN_PERMISO_ADMIN,
  MENSAJE_SIN_PERMISO_ESCRITURA,
  MENSAJE_SIN_SECCIONES,
  MENSAJE_TEMA_ARCHIVADO,
  MENSAJE_TEMA_ARCHIVADO_SESION,
  MENSAJE_TEMA_CATEGORIA_INCORRECTA,
  MENSAJE_TEMA_CATEGORIA_PROGRAMADA,
  MENSAJE_TEMA_NO_ENCONTRADO,
  MENSAJE_TEMA_OCUPADO,
} from "./errors.ts";
import type { StudyErrorCode, StudyFieldErrors } from "./state.ts";

export function mapStudyGuardFailure(
  reason: Exclude<AdminGuardFailureReason, "unauthenticated">,
  options: { adminOnly: boolean },
): { message: string; code: StudyErrorCode } {
  if (reason === "error") {
    return { message: MENSAJE_ERROR_ESTUDIO, code: "server" };
  }
  if (reason === "pending") {
    return { message: MENSAJE_SESION_PENDIENTE, code: "forbidden" };
  }
  return {
    message: options.adminOnly
      ? MENSAJE_SIN_PERMISO_ADMIN
      : MENSAJE_SIN_PERMISO_ESCRITURA,
    code: "forbidden",
  };
}

export function mapValidationFieldErrors(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>,
): StudyFieldErrors {
  const fieldErrors: StudyFieldErrors = {};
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

type RpcErrorLike = { message?: unknown; details?: unknown } | null | undefined;

type RpcErrorMapping = {
  message: string;
  code: StudyErrorCode;
};

const RPC_ERROR_MAP: ReadonlyArray<[string, RpcErrorMapping]> = [
  ["study_plan_has_sessions", { message: MENSAJE_PLAN_CON_SESIONES, code: "conflict" }],
  ["study_month_invalid", { message: "El mes no es válido.", code: "validation" }],
  ["study_plan_invalid", { message: MENSAJE_ERROR_ESTUDIO, code: "server" }],
  ["study_week_invalid", { message: MENSAJE_ERROR_ESTUDIO, code: "server" }],
  ["study_week_not_found", { message: MENSAJE_SEMANA_NO_ENCONTRADA, code: "not_found" }],
  ["study_week_has_session", { message: MENSAJE_SEMANA_YA_ARMADA, code: "conflict" }],
  ["study_jw_only_first", { message: MENSAJE_JW_SOLO_PRIMERAS, code: "validation" }],
  ["study_jw_must_stay", { message: MENSAJE_JW_PERMANECE, code: "validation" }],
  ["study_week_category_locked", { message: MENSAJE_SEMANA_CON_SESION, code: "conflict" }],
  ["study_plan_not_found", { message: MENSAJE_PLAN_NO_ENCONTRADO, code: "not_found" }],
  ["study_topic_not_found", { message: MENSAJE_TEMA_NO_ENCONTRADO, code: "not_found" }],
  ["study_topic_archived", { message: MENSAJE_TEMA_ARCHIVADO, code: "conflict" }],
  ["study_topic_category_locked", { message: MENSAJE_TEMA_CATEGORIA_PROGRAMADA, code: "conflict" }],
  ["study_topic_category_mismatch", { message: MENSAJE_TEMA_CATEGORIA_INCORRECTA, code: "validation" }],
  ["study_topic_already_scheduled", { message: MENSAJE_TEMA_OCUPADO, code: "conflict" }],
  ["study_topic_archived_session", { message: MENSAJE_TEMA_ARCHIVADO_SESION, code: "conflict" }],
  ["study_date_required", { message: "Elige la fecha de la sesión.", code: "validation" }],
  ["study_date_out_of_week", { message: MENSAJE_FECHA_FUERA_SEMANA, code: "validation" }],
  ["study_end_time_without_start", { message: MENSAJE_HORA_FIN_SIN_INICIO, code: "validation" }],
  ["study_end_time_range", { message: MENSAJE_HORA_FIN_ANTERIOR, code: "validation" }],
  ["study_session_not_found", { message: MENSAJE_SESION_NO_ENCONTRADA, code: "not_found" }],
  ["study_session_archived", { message: MENSAJE_SESION_ARCHIVADA, code: "conflict" }],
  ["study_session_week_mismatch", { message: MENSAJE_SESION_SEMANA_DISTINTA, code: "conflict" }],
  ["study_sections_required", { message: MENSAJE_SIN_SECCIONES, code: "validation" }],
  ["study_responsible_invalid", { message: MENSAJE_RESPONSABLE_INVALIDO, code: "validation" }],
];

export function getStudyRpcErrorKey(error: RpcErrorLike): string | null {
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

export function mapStudyRpcError(
  error: RpcErrorLike,
  fallback: RpcErrorMapping = { message: MENSAJE_ERROR_ESTUDIO, code: "server" },
): RpcErrorMapping {
  const key = getStudyRpcErrorKey(error);
  if (!key) {
    return fallback;
  }
  return RPC_ERROR_MAP.find(([candidate]) => candidate === key)![1];
}
