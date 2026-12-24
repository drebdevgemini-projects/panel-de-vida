"use client";

import { useActionState, useState } from "react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";

import { changeOwnPasswordAction } from "@/app/actions/auth/change-password";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/password-field";
import {
  INITIAL_CHANGE_PASSWORD_STATE,
  type ChangePasswordState,
} from "@/lib/auth/change-password-state";

export function SettingsPasswordForm() {
  // Campos controlados para conservar lo escrito si hay un error.
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [state, formAction, isPending] = useActionState<
    ChangePasswordState,
    FormData
  >(async (prevState, formData) => {
    const result = await changeOwnPasswordAction(prevState, formData);
    if (result.status === "success") {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }
    return result;
  }, INITIAL_CHANGE_PASSWORD_STATE);

  const succeeded = state.status === "success";
  const errors = state.fieldErrors;

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-4"
    >
      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{state.message}</p>
        </div>
      ) : null}

      {succeeded && state.message ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface px-4 py-3 text-label text-on-surface"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{state.message}</p>
        </div>
      ) : null}

      <PasswordField
        id="ajustes-clave-actual"
        name="currentPassword"
        label="Contraseña actual"
        autoComplete="current-password"
        placeholder="La que usas para entrar"
        error={errors.currentPassword}
        value={currentPassword}
        onChange={setCurrentPassword}
        toggleLabels={{
          show: "Mostrar contraseña actual",
          hide: "Ocultar contraseña actual",
        }}
      />

      <PasswordField
        id="ajustes-clave-nueva"
        name="newPassword"
        label="Nueva contraseña"
        autoComplete="new-password"
        placeholder="Mínimo 8 caracteres"
        hint="Mínimo 8 caracteres. Debe ser distinta a la actual."
        error={errors.newPassword}
        value={newPassword}
        onChange={setNewPassword}
        toggleLabels={{
          show: "Mostrar nueva contraseña",
          hide: "Ocultar nueva contraseña",
        }}
      />

      <PasswordField
        id="ajustes-clave-confirmar"
        name="confirmPassword"
        label="Confirmar nueva contraseña"
        autoComplete="new-password"
        placeholder="Escríbela de nuevo"
        error={errors.confirmPassword}
        value={confirmPassword}
        onChange={setConfirmPassword}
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
          <span className="text-body-md">Guardar nueva contraseña</span>
        )}
      </Button>
    </form>
  );
}
