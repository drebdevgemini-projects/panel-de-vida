import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { LogoutForm } from "@/components/app/logout-form";
import { SettingsPasswordForm } from "@/components/app/settings-password-form";
import { PwaInstallCard } from "@/components/pwa/pwa-install-card";
import { getPanelContext } from "@/lib/app/panel-context";
import { getAccessLabel } from "@/lib/auth/module-access";

export const metadata: Metadata = {
  title: "Ajustes",
};

function getInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return "?";
  }
  return Array.from(trimmed)[0].toLocaleUpperCase("es-CO");
}

export default function AjustesPage() {
  return (
    <main className="flex flex-1 flex-col gap-6 px-5 pt-2 pb-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          Ajustes
        </h1>
        <p className="text-label text-on-surface-variant">
          Perfil, contraseña y aplicación móvil
        </p>
      </header>

      <Suspense fallback={<AjustesSkeleton />}>
        <AjustesContent />
      </Suspense>
    </main>
  );
}

async function AjustesContent() {
  const { profile, modules } = await getPanelContext();

  const roleLabel = profile.is_admin ? "Administrador" : "Integrante";
  const modulesSummary = profile.is_admin
    ? "Acceso completo a los 3 módulos"
    : modules.length > 0
      ? `Módulos: ${modules
          .map((module) => `${module.shortLabel} (${getAccessLabel(module.access)})`)
          .join(" · ")}`
      : "Aún no tienes módulos asignados";

  return (
    <div className="flex flex-1 flex-col gap-6">
      <section aria-labelledby="perfil-titulo" className="flex flex-col gap-3">
        <h2
          id="perfil-titulo"
          className="text-body-lg font-medium text-on-surface"
        >
          Perfil
        </h2>
        <article className="flex flex-col gap-4 rounded-xl border border-outline bg-surface p-5">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-variant text-label font-medium text-on-surface"
            >
              {getInitial(profile.display_name)}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <h3 className="text-body-lg break-words text-on-surface">
                {profile.display_name}
              </h3>
              <p className="text-label break-all text-on-surface-variant">
                {profile.email} · {roleLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-outline pt-3">
            <p className="min-w-0 flex-1 text-label text-pretty text-on-surface-variant">
              {modulesSummary}
            </p>
            {profile.is_admin ? (
              <Link
                href="/admin/usuarios"
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-label text-on-surface transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span>Permisos</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </article>
      </section>

      <PwaInstallCard />

      <section aria-labelledby="clave-titulo" className="flex flex-col gap-3">
        <h2
          id="clave-titulo"
          className="text-body-lg font-medium text-on-surface"
        >
          Contraseña
        </h2>
        <div className="flex flex-col gap-4 rounded-xl bg-card-neutral p-5">
          <p className="text-label text-pretty text-on-surface-variant">
            Cambia tu contraseña personal cuando quieras. Tu sesión en este
            celular seguirá abierta y no afectará a otros familiares.
          </p>
          <SettingsPasswordForm />
        </div>
      </section>

      <section
        aria-label="Sesión"
        className="flex flex-wrap items-center justify-between gap-3 border-t border-outline pt-4"
      >
        <p className="min-w-0 flex-1 text-label text-on-surface-variant">
          Sesión recordada en este celular
        </p>
        <LogoutForm userId={profile.id} />
      </section>
    </div>
  );
}

function AjustesSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-1 flex-col gap-6"
    >
      <span className="sr-only">Cargando tus ajustes…</span>
      <div aria-hidden="true" className="flex flex-1 flex-col gap-6">
        <div className="flex flex-col gap-3">
          <div className="h-7 w-24 animate-pulse rounded-full bg-surface-variant" />
          <div className="h-36 animate-pulse rounded-xl bg-surface-variant" />
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-surface-variant" />
        <div className="flex flex-col gap-3">
          <div className="h-7 w-32 animate-pulse rounded-full bg-surface-variant" />
          <div className="h-80 animate-pulse rounded-xl bg-surface-variant" />
        </div>
      </div>
    </div>
  );
}
