"use client";

import { useActionState } from "react";
import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
} from "lucide-react";

import { setUserActiveAction } from "@/app/actions/admin/set-user-active";
import { PermissionRow } from "@/components/admin/permission-row";
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog";
import { Button } from "@/components/ui/button";
import { getInitial, type AdminMatrixUser } from "@/lib/admin/admin-matrix";
import {
  INITIAL_SET_USER_ACTIVE_STATE,
  type SetUserActiveState,
} from "@/lib/admin/admin-state";
import { APP_MODULES, MODULE_CATALOG } from "@/lib/auth/module-access";

export function ManagedUserCard({ user }: { user: AdminMatrixUser }) {
  const [activeState, activeFormAction, activePending] = useActionState<
    SetUserActiveState,
    FormData
  >(setUserActiveAction, INITIAL_SET_USER_ACTIVE_STATE);

  const nextActive = !user.isActive;
  const activeLabel = user.isActive ? "Desactivar" : "Reactivar";
  const pendingLabel = user.isActive ? "Desactivando…" : "Reactivando…";

  return (
    <article className="flex flex-col gap-4 rounded-xl bg-card-neutral p-5">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-outline bg-surface text-label font-medium text-on-surface"
          >
            {getInitial(user.displayName)}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-body-lg break-words text-on-surface">
              {user.displayName}
            </h2>
            <p className="text-label text-on-surface-variant">
              {user.isActive ? "Activo" : "Desactivado"}
              {user.mustChangePassword
                ? " · Cambio de clave pendiente"
                : null}
            </p>
          </div>
        </div>

        <form
          action={activeFormAction}
          aria-busy={activePending}
          className="shrink-0"
        >
          <input type="hidden" name="userId" value={user.id} />
          <input
            type="hidden"
            name="active"
            value={nextActive ? "true" : "false"}
          />
          <Button
            type="submit"
            variant="outline"
            disabled={activePending}
            className="h-11 border-primary bg-surface px-4 text-on-surface"
          >
            {activePending ? (
              <LoaderCircle
                className="size-4 animate-spin"
                aria-hidden="true"
              />
            ) : null}
            <span className="text-label">
              {activePending ? pendingLabel : activeLabel}
            </span>
          </Button>
        </form>
      </header>

      <p className="-mt-2 break-words text-label text-on-surface-variant">
        {user.email}
      </p>

      {activeState.status === "success" ? (
        <p
          role="status"
          className="flex items-start gap-2 text-label text-pretty text-on-surface-variant"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{activeState.message}</span>
        </p>
      ) : null}

      {activeState.status === "error" && activeState.message ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{activeState.message}</p>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 border-t border-outline pt-4">
        {APP_MODULES.map((module) => (
          <PermissionRow
            key={module}
            userId={user.id}
            module={module}
            label={MODULE_CATALOG[module].shortLabel}
            level={user.levels[module]}
          />
        ))}
      </div>

      <footer className="border-t border-outline pt-4">
        <ResetPasswordDialog
          userId={user.id}
          displayName={user.displayName}
        />
      </footer>
    </article>
  );
}
