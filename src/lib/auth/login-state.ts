export type LoginFieldErrors = {
  email?: string;
  password?: string;
};

export type LoginState = {
  status: "idle" | "error";
  message: string | null;
  fieldErrors: LoginFieldErrors;
  email: string;
};

export const INITIAL_LOGIN_STATE: LoginState = {
  status: "idle",
  message: null,
  fieldErrors: {},
  email: "",
};
