export type StudyErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "pending"
  | "not_found"
  | "conflict"
  | "validation"
  | "server";

export type StudyFieldErrors = Record<string, string>;

export type TopicFormState = {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors: StudyFieldErrors;
  code?: StudyErrorCode;
  topicId?: string;
};

export type PlanActionState = {
  status: "idle" | "error" | "success";
  message: string | null;
  code?: StudyErrorCode;
};

export type PlanWeekState = PlanActionState & {
  updatedWeekIds?: string[];
};

export type CompleteSessionState = {
  status: "idle" | "error" | "success";
  message: string | null;
  code?: StudyErrorCode;
  topicId?: string;
};

export type SessionFormState = {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors: StudyFieldErrors;
  code?: StudyErrorCode;
  sessionId?: string;
};

export const INITIAL_TOPIC_FORM_STATE: TopicFormState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};

export const INITIAL_PLAN_ACTION_STATE: PlanActionState = {
  status: "idle",
  message: null,
};

export const INITIAL_PLAN_WEEK_STATE: PlanWeekState = {
  status: "idle",
  message: null,
};

export const INITIAL_COMPLETE_SESSION_STATE: CompleteSessionState = {
  status: "idle",
  message: null,
};

export const INITIAL_SESSION_FORM_STATE: SessionFormState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};
