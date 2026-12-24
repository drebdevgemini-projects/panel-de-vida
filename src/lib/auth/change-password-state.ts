export type ChangePasswordFieldErrors = {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
};

export type ChangePasswordState = {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors: ChangePasswordFieldErrors;
};

export const INITIAL_CHANGE_PASSWORD_STATE: ChangePasswordState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};
