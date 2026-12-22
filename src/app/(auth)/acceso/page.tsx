import type { Metadata } from "next";
import { Suspense } from "react";
import { CircleAlert, LockKeyhole } from "lucide-react";

import { LoginForm } from "@/components/auth/login-form";
import { MENSAJE_CUENTA_DESACTIVADA } from "@/lib/auth/auth-errors";

export const metadata: Metadata = {
  title: "Acceso",
};

type AccesoPageProps = {
  searchParams: Promise<{ estado?: string | string[] }>;
};

export default function AccesoPage({ searchParams }: AccesoPageProps) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-7 px-5 py-10">
      <header className="flex flex-col gap-2">
        <span className="text-label text-muted-foreground">
          Hogar · Acceso privado
        </span>
        <h1 className="font-heading text-heading-lg text-balance text-foreground">
          Panel de vida familiar
        </h1>
        <p className="text-body-md text-pretty text-muted-foreground">
          Ingresa con la cuenta que creó el administrador de tu hogar.
        </p>
      </header>

      <Suspense fallback={null}>
        <AvisoEstadoCuenta searchParams={searchParams} />
      </Suspense>

      <LoginForm />

      <aside
        id="ayuda-clave"
        className="flex items-start gap-3 rounded-xl bg-card-accent px-4 py-4 text-card-accent-fg"
      >
        <LockKeyhole className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="flex flex-col gap-1">
          <h2 className="text-label font-medium">¿Olvidaste tu contraseña?</h2>
          <p className="text-label text-pretty">
            Contacta al administrador del hogar para que te asigne una nueva.
            Solo el administrador puede crear cuentas y restablecer claves.
          </p>
        </div>
      </aside>
    </main>
  );
}

async function AvisoEstadoCuenta({
  searchParams,
}: {
  searchParams: AccesoPageProps["searchParams"];
}) {
  const { estado } = await searchParams;

  if (estado !== "desactivado") {
    return null;
  }

  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p className="text-pretty">{MENSAJE_CUENTA_DESACTIVADA}</p>
    </div>
  );
}
