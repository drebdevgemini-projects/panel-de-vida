import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Smartphone } from "lucide-react";

import { LogoutForm } from "@/components/app/logout-form";
import { SettingsPasswordForm } from "@/components/app/settings-password-form";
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
        <h2 id="perfil-titulo" className="text-heading-sm text-on-surface">
          Perfil
        </h2>
        <article className="flex flex-col gap-4 rounded-xl border border-outline bg-surface p-5">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-body-lg font-medium text-on-primary"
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

      <section aria-labelledby="pwa-titulo">
        <article className="flex flex-col gap-4 rounded-xl bg-card-accent p-5 text-card-accent-fg">
          <header className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-label">Aplicación móvil (PWA)</span>
              <h2
                id="pwa-titulo"
                className="text-heading-sm text-balance text-card-accent-fg"
              >
                Instalar en el celular
              </h2>
            </div>
            <Smartphone className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          </header>

          <p className="text-body-md text-pretty">
            Ábrela desde la pantalla de inicio, sin la barra del navegador y con
            acceso rápido aunque no tengas conexión.
          </p>

          <div className="flex flex-col gap-3">
            <div className="rounded-lg bg-surface/70 p-4">
              <h3 className="text-label font-medium">En Android (Chrome)</h3>
              <ol className="mt-1 flex list-decimal flex-col gap-1 pl-4 text-label text-pretty">
                <li>Abre el panel en Chrome.</li>
                <li>
                  Toca el menú de tres puntos y elige «Instalar app» o «Añadir a
                  pantalla de inicio».
                </li>
                <li>Confirma para añadir el ícono a tu pantalla de inicio.</li>
              </ol>
            </div>

            <div className="rounded-lg bg-surface/70 p-4">
              <h3 className="text-label font-medium">En iPhone (Safari)</h3>
              <ol className="mt-1 flex list-decimal flex-col gap-1 pl-4 text-label text-pretty">
                <li>Abre el panel en Safari.</li>
                <li>
                  Toca el botón Compartir (el cuadro con la flecha hacia
                  arriba).
                </li>
                <li>
                  Elige «Añadir a pantalla de inicio» y confirma en «Añadir».
                </li>
              </ol>
            </div>
          </div>
        </article>
      </section>

      <section aria-labelledby="clave-titulo" className="flex flex-col gap-3">
        <h2 id="clave-titulo" className="text-heading-sm text-on-surface">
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
