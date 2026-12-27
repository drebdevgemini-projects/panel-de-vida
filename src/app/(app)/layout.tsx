import { Suspense, type ReactNode } from "react";
import Link from "next/link";

import { BottomNav, type BottomNavItem } from "@/components/app/bottom-nav";
import { getPanelContext } from "@/lib/app/panel-context";

function getDisplayInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return "?";
  }
  const first = Array.from(trimmed)[0] ?? "?";
  return first.toLocaleUpperCase("es-CO");
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const { profile, modules } = await getPanelContext();

  // Horario semanal (spec 002), Estudio bíblico (spec 003) y Finanzas
  // (spec 004) tienen rutas activas en el shell autenticado.
  const navItems: BottomNavItem[] = [
    { key: "hoy", label: "Hoy", icon: "hoy", href: "/hoy" },
    ...modules.map<BottomNavItem>((module) => ({
      key: module.key,
      label: module.shortLabel,
      icon: module.key,
      href:
        module.key === "horario"
          ? "/horario"
          : module.key === "estudio"
            ? "/estudio"
            : "/finanzas",
    })),
    {
      key: "ajustes",
      label: "Ajustes",
      icon: "ajustes",
      href: "/ajustes",
    },
  ];

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-surface">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-full focus:bg-primary focus:px-4 focus:text-label focus:text-on-primary focus:outline-2 focus:outline-offset-2 focus:outline-primary"
      >
        Saltar al contenido principal
      </a>

      <header
        className="flex items-center justify-between gap-3 px-5 pb-3"
        style={{
          paddingTop: "max(1.25rem, calc(env(safe-area-inset-top) + 0.5rem))",
        }}
      >
        <span className="text-label text-on-surface-variant">
          Panel familiar
        </span>
        <Link
          href="/ajustes"
          aria-label={`Ir a Ajustes de ${profile.display_name}`}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-variant text-label font-medium text-on-surface transition-colors hover:bg-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span aria-hidden="true">
            {getDisplayInitial(profile.display_name)}
          </span>
        </Link>
      </header>

      <div
        id="contenido-principal"
        className="flex flex-1 flex-col"
        style={{
          paddingBottom: "calc(6rem + env(safe-area-inset-bottom))",
        }}
      >
        {children}
      </div>

      <BottomNav items={navItems} />
    </div>
  );
}

function ShellFallback() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-surface">
      <div
        role="status"
        aria-live="polite"
        className="flex flex-1 flex-col gap-6 px-5 pt-5 pb-24"
      >
        <span className="sr-only">Cargando tu panel…</span>
        <div
          aria-hidden="true"
          className="flex items-center justify-between gap-3"
        >
          <div className="h-5 w-28 animate-pulse rounded-full bg-surface-variant" />
          <div className="size-11 animate-pulse rounded-full bg-surface-variant" />
        </div>
        <div aria-hidden="true" className="flex flex-col gap-3">
          <div className="h-5 w-36 animate-pulse rounded-full bg-surface-variant" />
          <div className="h-9 w-56 animate-pulse rounded-full bg-surface-variant" />
        </div>
        <div aria-hidden="true" className="flex flex-col gap-3">
          <div className="h-28 animate-pulse rounded-xl bg-surface-variant" />
          <div className="h-28 animate-pulse rounded-xl bg-surface-variant" />
        </div>
      </div>
    </div>
  );
}
