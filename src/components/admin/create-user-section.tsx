"use client";

import { useActionState, useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  UserPlus,
} from "lucide-react";

import { createUserAction } from "@/app/actions/admin/create-user";
import { PasswordField } from "@/components/admin/password-field";
import { Button } from "@/components/ui/button";
import {
  INITIAL_CREATE_USER_STATE,
  type CreateUserState,
} from "@/lib/admin/admin-state";

const inputClassName =
  "h-12 w-full rounded-md border border-input-border bg-input-bg px-4 text-body-md text-input-fg placeholder:text-input-placeholder transition-colors outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive";

export function CreateUserSection({ totalUsers }: { totalUsers: number }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-heading text-heading-lg text-balance text-on-surface">
            Usuarios y permisos
          </h1>
          <p className="text-label text-on-surface-variant">
            {totalUsers} {totalUsers === 1 ? "integrante" : "integrantes"} ·
            Matriz por módulo
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-controls="crear-usuario-panel"
          className="shrink-0 px-4"
        >
          <UserPlus className="size-4" aria-hidden="true" />
          <span className="text-label">
            {open ? "Cerrar" : "Crear cuenta"}
          </span>
        </Button>
      </header>

      {open ? (
        <section
          id="crear-usuario-panel"
          aria-labelledby="crear-usuario-titulo"
          className="rounded-xl border border-primary bg-surface p-5"
        >
          <CreateUserPanel />
        </section>
      ) : null}

      <aside className="flex items-center gap-3 rounded-xl bg-card-accent p-4 text-card-accent-fg">
        <CircleCheck className="size-5 shrink-0" aria-hidden="true" />
        <p className="text-label text-pretty">
          Quien es responsable de una actividad puede marcarla como hecha
          aunque tenga nivel Lector en Horario.
        </p>
      </aside>
    </>
  );
}

function CreateUserPanel() {
  const [formKey, setFormKey] = useState(0);
  return <CreateUserForm key={formKey} onStartOver={() => setFormKey((k) => k + 1)} />;
}

function CreateUserForm({ onStartOver }: { onStartOver: () => void }) {
  const [state, formAction, isPending] = useActionState<
    CreateUserState,
    FormData
  >(createUserAction, INITIAL_CREATE_USER_STATE);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");

  if (state.status === "success" && state.created) {
    return (
      <div role="status" aria-live="polite" className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <CircleCheck
            className="mt-0.5 size-5 shrink-0 text-on-surface"
            aria-hidden="true"
          />
          <div className="flex flex-col gap-1">
            <h2
              id="crear-usuario-titulo"
              className="text-body-lg text-on-surface"
            >
              Cuenta creada
            </h2>
            <p className="text-label text-pretty text-on-surface-variant">
              {state.message}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-md bg-surface-fog px-4 py-3 text-label">
          <dt className="text-muted-foreground">Nombre</dt>
          <dd className="min-w-0 break-words text-on-surface">
            {state.created.displayName}
          </dd>
          <dt className="text-muted-foreground">Correo o alias</dt>
          <dd className="min-w-0 break-all text-on-surface">
            {state.created.email}
          </dd>
        </dl>

        <Button
          type="button"
          variant="outline"
          onClick={onStartOver}
          className="h-11 w-full border-primary bg-surface text-on-surface"
        >
          <span className="text-label">Crear otra cuenta</span>
        </Button>
      </div>
    );
  }

  const errors = state.fieldErrors;

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-4"
    >
      <h2 id="crear-usuario-titulo" className="text-body-lg text-on-surface">
        Crear cuenta familiar
      </h2>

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
          htmlFor="nuevo-nombre"
          className="text-label font-medium text-on-surface"
        >
          Nombre visible
        </label>
        <input
          id="nuevo-nombre"
          name="displayName"
          type="text"
          autoComplete="off"
          placeholder="Ej. Laura"
          maxLength={80}
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          aria-invalid={errors.displayName ? true : undefined}
          aria-describedby={errors.displayName ? "nuevo-nombre-error" : undefined}
          className={inputClassName}
        />
        {errors.displayName ? (
          <p
            id="nuevo-nombre-error"
            role="alert"
            className="text-label text-destructive"
          >
            {errors.displayName}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <label
          htmlFor="nuevo-correo"
          className="text-label font-medium text-on-surface"
        >
          Correo o alias
        </label>
        <input
          id="nuevo-correo"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="nombre@correo.com o alias@familia.local"
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "nuevo-correo-error" : undefined}
          className={inputClassName}
        />
        {errors.email ? (
          <p
            id="nuevo-correo-error"
            role="alert"
            className="text-label text-destructive"
          >
            {errors.email}
          </p>
        ) : null}
      </div>

      <PasswordField
        id="nueva-clave-temporal"
        name="temporaryPassword"
        label="Contraseña temporal"
        autoComplete="new-password"
        placeholder="Mínimo 8 caracteres"
        hint="Compártela con la persona; deberá cambiarla al entrar."
        error={errors.temporaryPassword}
        value={temporaryPassword}
        onChange={setTemporaryPassword}
        toggleLabels={{
          show: "Mostrar contraseña temporal",
          hide: "Ocultar contraseña temporal",
        }}
      />

      <Button type="submit" disabled={isPending} className="h-12 w-full">
        {isPending ? (
          <>
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
            <span className="text-body-md">Creando cuenta…</span>
          </>
        ) : (
          <span className="text-body-md">Crear cuenta</span>
        )}
      </Button>
    </form>
  );
}
