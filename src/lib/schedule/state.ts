export type ScheduleActionErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "pending"
  | "not_found"
  | "conflict"
  | "validation"
  | "server";

export type ScheduleFieldErrors = Record<string, string>;

export type ActivityFormState = {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors: ScheduleFieldErrors;
  code?: ScheduleActionErrorCode;
  activityId?: string;
};

export type OccurrenceActionState = {
  status: "idle" | "error" | "success";
  message: string | null;
  code?: ScheduleActionErrorCode;
  occurrenceId?: string;
};

export const INITIAL_ACTIVITY_FORM_STATE: ActivityFormState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};

export const INITIAL_OCCURRENCE_ACTION_STATE: OccurrenceActionState = {
  status: "idle",
  message: null,
};
