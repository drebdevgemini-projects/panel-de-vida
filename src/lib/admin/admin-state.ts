import type { AppModule, ModuleLevel } from "@/lib/auth/module-access";

export type AdminErrorCode =
  | "forbidden"
  | "not_found"
  | "conflict"
  | "validation"
  | "server";

export type CreateUserFieldErrors = {
  displayName?: string;
  email?: string;
  temporaryPassword?: string;
};

export type CreatedUserSummary = {
  id: string;
  email: string;
  displayName: string;
};

export type CreateUserState = {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors: CreateUserFieldErrors;
  code?: AdminErrorCode;
  created?: CreatedUserSummary;
};

export type ResetPasswordFieldErrors = {
  temporaryPassword?: string;
};

export type ResetPasswordState = {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors: ResetPasswordFieldErrors;
  code?: AdminErrorCode;
  userId?: string;
};

export type UpdatePermissionState = {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors: Record<string, never>;
  code?: AdminErrorCode;
  updated?: {
    userId: string;
    module: AppModule;
    level: ModuleLevel;
  };
};

export type SetUserActiveState = {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors: Record<string, never>;
  code?: AdminErrorCode;
  updated?: {
    userId: string;
    active: boolean;
  };
};

export const INITIAL_CREATE_USER_STATE: CreateUserState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};

export const INITIAL_RESET_PASSWORD_STATE: ResetPasswordState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};

export const INITIAL_UPDATE_PERMISSION_STATE: UpdatePermissionState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};

export const INITIAL_SET_USER_ACTIVE_STATE: SetUserActiveState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};
