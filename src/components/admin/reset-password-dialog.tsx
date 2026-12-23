"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  KeyRound,
  LoaderCircle,
} from "lucide-react";

import { resetPasswordAction } from "@/app/actions/admin/reset-password";
import { PasswordField } from "@/components/admin/password-field";
import { Button } from "@/components/ui/button";
import {
  INITIAL_RESET_PASSWORD_STATE,
  type ResetPasswordState,
} from "@/lib/admin/admin-state";

type ResetPasswordDialogProps = {
  userId: string;
  displayName: string;
};

export function ResetPasswordDialog({
  userId,
  displayName,
}: ResetPasswordDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-11 w-full border-outline bg-surface text-on-surface"
      >
        <KeyRound className="size-4" aria-hidden="true" />
        <span className="text-label">Restablecer contraseña</span>
      </Button>

      {open ? (
        <ResetPasswordDialogContent
          userId={userId}
          displayName={displayName}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function ResetPasswordDialogContent({
  userId,
  displayName,
  onClose,
}: ResetPasswordDialogProps & { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, formAction, isPending] = useActionState<
    ResetPasswordState,
    FormData
  >(resetPasswordAction, INITIAL_RESET_PASSWORD_STATE);
  const [temporaryPassword, setTemporaryPassword] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const fieldId = `reset-password-${userId}`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="reset-password-titulo"
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-2.5rem)] w-[calc(100%-2.5rem)] max-w-sm overflow-y-auto rounded-lg border border-outline bg-surface p-0 text-on-surface shadow-[var(--overlay-shadow-lg)] backdrop:bg-ink-black/40"
    >
      {state.status === "success" ? (
        <div role="status" aria-live="polite" className="flex flex-col gap-4 p-5">
          <div className="flex items-start gap-3">
            <CircleCheck
              className="mt-0.5 size-5 shrink-0 text-on-surface"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-1">
              <h2
                id="reset-password-titulo"
                className="font-heading text-heading-sm text-balance text-on-surface"
              >
                Contraseña actualizada
              </h2>
              <p className="text-label text-pretty text-on-surface-variant">
                {state.message}
              </p>
            </div>
          </div>
          <Button type="button" onClick={onClose} className="h-11 w-full">
            <span className="text-body-md">Listo</span>
          </Button>
        </div>
      ) : (
        <form
          action={formAction}
          noValidate
          aria-busy={isPending}
          className="flex flex-col gap-4 p-5"
        >
          <header className="flex flex-col gap-1">
            <h2
              id="reset-password-titulo"
              className="font-heading text-heading-sm text-balance text-on-surface"
            >
              Restablecer contraseña
            </h2>
            <p className="text-label text-pretty text-on-surface-variant">
              Asigna una contraseña temporal nueva para {displayName}. Deberá
              cambiarla en su próximo ingreso.
            </p>
          </header>

          {state.message ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
            >
              <CircleAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p className="text-pretty">{state.message}</p>
            </div>
          ) : null}

          <input type="hidden" name="userId" value={userId} />

          <PasswordField
            id={fieldId}
            name="temporaryPassword"
            label="Nueva contraseña temporal"
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            hint="Mínimo 8 caracteres."
            error={state.fieldErrors.temporaryPassword}
            value={temporaryPassword}
            onChange={setTemporaryPassword}
            toggleLabels={{
              show: "Mostrar contraseña temporal",
              hide: "Ocultar contraseña temporal",
            }}
          />

          <div className="flex flex-col gap-2">
            <Button type="submit" disabled={isPending} className="h-12 w-full">
              {isPending ? (
                <>
                  <LoaderCircle
                    className="size-5 animate-spin"
                    aria-hidden="true"
                  />
                  <span className="text-body-md">Guardando…</span>
                </>
              ) : (
                <span className="text-body-md">
                  Guardar contraseña temporal
                </span>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
              className="h-11 w-full border-primary bg-surface text-on-surface"
            >
              <span className="text-label">Cancelar</span>
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
