import type { Metadata } from "next";
import { KeyRound } from "lucide-react";

import { ChangePasswordForm } from "@/components/auth/change-password-form";

export const metadata: Metadata = {
  title: "Cambiar contraseña",
};

export default function CambiarClavePage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-7 px-5 py-10">
      <header className="flex flex-col gap-2">
        <span className="text-label text-muted-foreground">
          Hogar · Primer ingreso
        </span>
        <h1 className="font-heading text-heading-lg text-balance text-foreground">
          Crea tu contraseña personal
        </h1>
        <p className="text-body-md text-pretty text-muted-foreground">
          Antes de entrar al panel, cambia la contraseña temporal por una que
          solo tú conozcas.
        </p>
      </header>

      <ChangePasswordForm />

      <aside className="flex items-start gap-3 rounded-xl bg-card-accent px-4 py-4 text-card-accent-fg">
        <KeyRound className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="flex flex-col gap-1">
          <h2 className="text-label font-medium">¿Qué contraseña elegir?</h2>
          <p className="text-label text-pretty">
            Debe tener al menos 8 caracteres y ser distinta a la temporal. Si
            más adelante la olvidas, el administrador del hogar podrá asignarte
            una nueva.
          </p>
        </div>
      </aside>
    </main>
  );
}
