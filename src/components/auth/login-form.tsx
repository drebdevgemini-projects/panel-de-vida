"use client";

import { useActionState, useState } from "react";
import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";

import { loginAction } from "@/app/actions/auth/login";
import { Button } from "@/components/ui/button";
import {
  INITIAL_LOGIN_STATE,
  type LoginState,
} from "@/lib/auth/login-state";

const inputClassName =
  "h-12 w-full rounded-md border border-input-border bg-input-bg px-4 text-body-md text-input-fg placeholder:text-input-placeholder transition-colors outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive";

export function LoginForm() {
  const [state, formAction, isPending] = useActionState<LoginState, FormData>(
    loginAction,
    INITIAL_LOGIN_STATE,
  );
  const [email, setEmail] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const emailError = state.fieldErrors.email;
  const passwordError = state.fieldErrors.password;

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-4"
    >
      {state.message ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{state.message}</p>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <label
          htmlFor="email"
          className="text-label font-medium text-on-surface"
        >
          Correo electrónico
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="nombre@correo.com"
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? "email-error" : undefined}
          className={inputClassName}
        />
        {emailError ? (
          <p id="email-error" role="alert" className="text-label text-destructive">
            {emailError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <label
          htmlFor="password"
          className="text-label font-medium text-on-surface"
        >
          Contraseña
        </label>
        <div className="relative flex items-center">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="••••••••"
            maxLength={72}
            aria-invalid={passwordError ? true : undefined}
            aria-describedby={passwordError ? "password-error" : undefined}
            className={`${inputClassName} pr-14`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={showPassword}
            aria-controls="password"
            className="absolute right-1 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-variant hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
          >
            {showPassword ? (
              <EyeOff className="size-5" aria-hidden="true" />
            ) : (
              <Eye className="size-5" aria-hidden="true" />
            )}
          </button>
        </div>
        {passwordError ? (
          <p
            id="password-error"
            role="alert"
            className="text-label text-destructive"
          >
            {passwordError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-label text-on-surface">
          <input
            type="checkbox"
            name="remember"
            value="on"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
            className="size-5 shrink-0 accent-primary"
          />
          Mantener sesión iniciada
        </label>
        <a
          href="#ayuda-clave"
          className="inline-flex min-h-11 items-center text-label text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Olvidé mi clave
        </a>
      </div>

      <Button type="submit" disabled={isPending} className="h-12 w-full">
        {isPending ? (
          <>
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
            <span className="text-body-md">Ingresando…</span>
          </>
        ) : (
          <span className="text-body-md">Entrar al panel</span>
        )}
      </Button>
    </form>
  );
}
