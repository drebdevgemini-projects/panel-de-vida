"use client";

import { useActionState, useState } from "react";
import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";

import { changePasswordAction } from "@/app/actions/auth/change-password";
import { Button } from "@/components/ui/button";
import {
  INITIAL_CHANGE_PASSWORD_STATE,
  type ChangePasswordState,
} from "@/lib/auth/change-password-state";

const inputClassName =
  "h-12 w-full rounded-md border border-input-border bg-input-bg px-4 text-body-md text-input-fg placeholder:text-input-placeholder transition-colors outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive";

type PasswordFieldName = "currentPassword" | "newPassword" | "confirmPassword";

type PasswordFieldProps = {
  id: string;
  name: PasswordFieldName;
  label: string;
  autoComplete: string;
  placeholder: string;
  error?: string;
  hint?: string;
  toggleLabels: { show: string; hide: string };
};

function PasswordField({
  id,
  name,
  label,
  autoComplete,
  placeholder,
  error,
  hint,
  toggleLabels,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const describedBy =
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-label font-medium text-on-surface">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          maxLength={72}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${inputClassName} pr-14`}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? toggleLabels.hide : toggleLabels.show}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute right-1 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-variant hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          {visible ? (
            <EyeOff className="size-5" aria-hidden="true" />
          ) : (
            <Eye className="size-5" aria-hidden="true" />
          )}
        </button>
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-label text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-label text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ChangePasswordForm() {
  const [state, formAction, isPending] = useActionState<
    ChangePasswordState,
    FormData
  >(changePasswordAction, INITIAL_CHANGE_PASSWORD_STATE);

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

      <PasswordField
        id="current-password"
        name="currentPassword"
        label="Contraseña temporal"
        autoComplete="current-password"
        placeholder="La que te entregó el administrador"
        error={state.fieldErrors.currentPassword}
        toggleLabels={{
          show: "Mostrar contraseña temporal",
          hide: "Ocultar contraseña temporal",
        }}
      />

      <PasswordField
        id="new-password"
        name="newPassword"
        label="Nueva contraseña"
        autoComplete="new-password"
        placeholder="Mínimo 8 caracteres"
        hint="Mínimo 8 caracteres."
        error={state.fieldErrors.newPassword}
        toggleLabels={{
          show: "Mostrar nueva contraseña",
          hide: "Ocultar nueva contraseña",
        }}
      />

      <PasswordField
        id="confirm-password"
        name="confirmPassword"
        label="Confirmar nueva contraseña"
        autoComplete="new-password"
        placeholder="Escríbela de nuevo"
        error={state.fieldErrors.confirmPassword}
        toggleLabels={{
          show: "Mostrar confirmación de contraseña",
          hide: "Ocultar confirmación de contraseña",
        }}
      />

      <Button type="submit" disabled={isPending} className="h-12 w-full">
        {isPending ? (
          <>
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
            <span className="text-body-md">Guardando…</span>
          </>
        ) : (
          <span className="text-body-md">Guardar contraseña</span>
        )}
      </Button>
    </form>
  );
}
