import {
  SCHEDULE_ERROR_MESSAGES,
  SCHEDULE_FALLBACK_ERROR,
  getScheduleErrorCode,
  type ScheduleErrorCode,
} from "./errors.ts";
import type {
  ScheduleActionErrorCode,
  ScheduleFieldErrors,
} from "./state.ts";

export type ScheduleGuardFailureReason =
  | "unauthenticated"
  | "forbidden"
  | "pending"
  | "error";

const MENSAJE_CLAVE_PENDIENTE =
  "Debes cambiar tu contraseña temporal antes de continuar.";

export function mapScheduleGuardFailure(
  reason: Exclude<ScheduleGuardFailureReason, "unauthenticated">,
): { message: string; code: ScheduleActionErrorCode } {
  if (reason === "error") {
    return { message: SCHEDULE_FALLBACK_ERROR, code: "server" };
  }
  if (reason === "pending") {
    return { message: MENSAJE_CLAVE_PENDIENTE, code: "pending" };
  }
  return {
    message: SCHEDULE_ERROR_MESSAGES.schedule_forbidden,
    code: "forbidden",
  };
}

type RpcErrorClassification = {
  code: ScheduleActionErrorCode;
  field?: string;
};

const ERROR_CLASSIFICATION: Record<ScheduleErrorCode, RpcErrorClassification> =
  {
    schedule_forbidden: { code: "forbidden" },
    schedule_no_assignees: { code: "validation", field: "assigneeIds" },
    schedule_assignee_invalid: { code: "validation", field: "assigneeIds" },
    schedule_title_invalid: { code: "validation", field: "title" },
    schedule_time_invalid: { code: "validation", field: "time" },
    schedule_end_time_without_start: { code: "validation", field: "endTime" },
    schedule_end_time_range: { code: "validation", field: "endTime" },
    schedule_duration_invalid: { code: "validation", field: "endTime" },
    schedule_study_managed: { code: "conflict" },
    schedule_notes_invalid: { code: "validation", field: "notes" },
    schedule_kind_invalid: { code: "validation", field: "kind" },
    schedule_weekday_invalid: { code: "validation", field: "weekdays" },
    schedule_date_invalid: { code: "validation", field: "scheduledDate" },
    schedule_date_past: { code: "validation", field: "scheduledDate" },
    schedule_duplicate_date: { code: "conflict", field: "scheduledDate" },
    schedule_activity_not_found: { code: "not_found" },
    schedule_activity_archived: { code: "conflict" },
    schedule_activity_locked: { code: "conflict" },
    schedule_type_locked: { code: "conflict", field: "kind" },
    schedule_occurrence_not_found: { code: "not_found" },
    schedule_occurrence_skipped: { code: "conflict" },
    schedule_occurrence_completed: { code: "conflict" },
    schedule_occurrence_future: { code: "conflict" },
    schedule_occurrence_closed: { code: "conflict" },
    schedule_occurrence_exists: { code: "conflict", field: "scheduledDate" },
    schedule_invalid_input: { code: "validation" },
    schedule_range_invalid: { code: "validation" },
  };

export type MappedScheduleRpcError = {
  message: string;
  code: ScheduleActionErrorCode;
  fieldErrors: ScheduleFieldErrors;
};

export function mapScheduleRpcError(error: unknown): MappedScheduleRpcError {
  const rpcCode = getScheduleErrorCode(error);
  if (rpcCode) {
    const message = SCHEDULE_ERROR_MESSAGES[rpcCode];
    const info = ERROR_CLASSIFICATION[rpcCode];
    const fieldErrors: ScheduleFieldErrors = info.field
      ? { [info.field]: message }
      : {};
    return {
      message,
      code: info.code,
      fieldErrors,
    };
  }

  if (error && typeof error === "object") {
    const pgCode = (error as { code?: unknown }).code;
    if (pgCode === "42501") {
      return {
        message: SCHEDULE_ERROR_MESSAGES.schedule_forbidden,
        code: "forbidden",
        fieldErrors: {},
      };
    }
  }

  return {
    message: SCHEDULE_FALLBACK_ERROR,
    code: "server",
    fieldErrors: {},
  };
}
