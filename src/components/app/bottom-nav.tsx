"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  House,
  Settings,
  Wallet,
} from "lucide-react";

export type BottomNavIcon =
  | "hoy"
  | "horario"
  | "finanzas"
  | "estudio"
  | "ajustes";

export type BottomNavItem = {
  key: string;
  label: string;
  icon: BottomNavIcon;
  /** Si falta, el destino se muestra como no disponible (próximamente). */
  href?: string;
  /** Desactiva el prefetch mientras la ruta destino aún no exista. */
  prefetch?: boolean;
};

const ICONS = {
  hoy: House,
  horario: CalendarDays,
  finanzas: Wallet,
  estudio: BookOpen,
  ajustes: Settings,
} as const;

export function BottomNav({ items }: { items: readonly BottomNavItem[] }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-md border-t border-outline bg-nav-bg px-2 pt-1"
      style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
    >
      <ul
        className="grid items-center gap-0.5"
        style={{
          gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
        }}
      >
        {items.map((item) => {
          const Icon = ICONS[item.icon];
          const active =
            typeof pathname === "string" &&
            item.href !== undefined &&
            (pathname === item.href || pathname.startsWith(`${item.href}/`));

          if (!item.href) {
            return (
              <li key={item.key}>
                <span
                  aria-disabled="true"
                  title="Disponible próximamente"
                  className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-label text-nav-muted opacity-60"
                >
                  <Icon
                    className="size-5 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="max-w-full truncate">
                    {item.label}
                    <span className="sr-only"> (próximamente)</span>
                  </span>
                </span>
              </li>
            );
          }

          return (
            <li key={item.key}>
              <Link
                href={item.href}
                prefetch={item.prefetch}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary ${
                  active
                    ? "text-nav-fg"
                    : "text-nav-muted hover:text-nav-fg"
                }`}
              >
                <Icon
                  className="size-5 shrink-0"
                  strokeWidth={active ? 2.25 : 1.75}
                  aria-hidden="true"
                />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
