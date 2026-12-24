import { Suspense, type ReactNode } from "react";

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

  // Horario semanal (spec 002) y Estudio bíblico (spec 003) ya tienen rutas
  // activas. Finanzas sigue como destino no interactivo hasta su fase.
  const navItems: BottomNavItem[] = [
    { key: "hoy", label: "Hoy", icon: "hoy", href: "/hoy" },
    ...modules.map<BottomNavItem>((module) => ({
      key: module.key,
      label: module.shortLabel,
      icon: module.key,
      ...(module.key === "horario"
        ? { href: "/horario" }
        : module.key === "estudio"
          ? { href: "/estudio" }
          : {}),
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
      <header className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
        <span className="text-label text-on-surface-variant">
          Panel familiar
        </span>
        <span
          role="img"
          aria-label={`Usuario ${profile.display_name}`}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-variant text-label font-medium text-on-surface"
        >
          <span aria-hidden="true">
            {getDisplayInitial(profile.display_name)}
          </span>
        </span>
      </header>

      <div className="flex flex-1 flex-col pb-24">{children}</div>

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
