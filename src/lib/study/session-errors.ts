import { getStudyRpcErrorKey, mapStudyRpcError } from "./action-errors.ts";
import {
  MENSAJE_ERROR_ESTUDIO,
  MENSAJE_FECHA_FUERA_SEMANA,
  MENSAJE_HORA_FIN_ANTERIOR,
  MENSAJE_HORA_FIN_SIN_INICIO,
  MENSAJE_SEMANA_YA_ARMADA,
  MENSAJE_SIN_SECCIONES,
  MENSAJE_TEMA_CATEGORIA_INCORRECTA,
} from "./errors.ts";
import type { StudyErrorCode, StudyFieldErrors } from "./state.ts";

export type SessionFieldErrorMap = {
  fieldErrors: StudyFieldErrors;
  code: StudyErrorCode;
  message: string;
};

/**
 * Asigna el error transaccional de la sesión al campo correspondiente para
 * mostrar el mensaje junto al control que lo causó.
 */
export function mapSessionFieldError(error: unknown): SessionFieldErrorMap {
  const key = getStudyRpcErrorKey(
    error && typeof error === "object"
      ? (error as { message?: unknown; details?: unknown })
      : null,
  );
  const mapped = mapStudyRpcError(
    error && typeof error === "object"
      ? (error as { message?: unknown; details?: unknown })
      : null,
  );

  if (key === "study_date_out_of_week" || key === "study_date_required") {
    return {
      fieldErrors: { scheduledDate: MENSAJE_FECHA_FUERA_SEMANA },
      code: "validation",
      message: mapped.message,
    };
  }
  if (key === "study_end_time_without_start") {
    return {
      fieldErrors: { scheduledEndTime: MENSAJE_HORA_FIN_SIN_INICIO },
      code: "validation",
      message: mapped.message,
    };
  }
  if (key === "study_end_time_range") {
    return {
      fieldErrors: { scheduledEndTime: MENSAJE_HORA_FIN_ANTERIOR },
      code: "validation",
      message: mapped.message,
    };
  }
  if (key === "study_topic_category_mismatch") {
    return {
      fieldErrors: { topicId: MENSAJE_TEMA_CATEGORIA_INCORRECTA },
      code: "validation",
      message: mapped.message,
    };
  }
  if (key === "study_sections_required") {
    return {
      fieldErrors: { sections: MENSAJE_SIN_SECCIONES },
      code: "validation",
      message: mapped.message,
    };
  }
  if (key === "study_week_has_session") {
    return {
      fieldErrors: { general: MENSAJE_SEMANA_YA_ARMADA },
      code: "conflict",
      message: mapped.message,
    };
  }
  if (!key) {
    return {
      fieldErrors: {},
      code: "server",
      message: MENSAJE_ERROR_ESTUDIO,
    };
  }
  return { fieldErrors: {}, code: mapped.code, message: mapped.message };
}
