"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { cn } from "cn";
import { ChevronDown } from "lucide-react";

export type FinanceTabKey =
  | "resumen"
  | "presupuesto"
  | "movimientos"
  | "cuentas"
  | "deudas"
  | "cierre"
  | "reportes"
  | "categorias";

const PRIMARY_TABS: ReadonlyArray<{
  key: "resumen" | "movimientos" | "presupuesto";
  label: string;
  href: string;
}> = [
  { key: "resumen", label: "Resumen", href: "/finanzas" },
  { key: "movimientos", label: "Movimientos", href: "/finanzas/movimientos" },
  { key: "presupuesto", label: "Presupuesto", href: "/finanzas/presupuesto" },
];

const MORE_TABS: ReadonlyArray<{
  key: FinanceTabKey;
  label: string;
  description: string;
  href: string;
}> = [
  {
    key: "cuentas",
    label: "Cuentas",
    description: "Saldos, cuentas y ahorros",
    href: "/finanzas/cuentas",
  },
  {
    key: "deudas",
    label: "Deudas",
    description: "Deudas vigentes y abonos",
    href: "/finanzas/deudas",
  },
  {
    key: "categorias",
    label: "Categorías",
    description: "Categorías de gasto del hogar",
    href: "/finanzas/categorias",
  },
  {
    key: "reportes",
    label: "Reportes",
    description: "Reporte mensual y exportación",
    href: "/finanzas/reportes",
  },
  {
    key: "cierre",
    label: "Cierre",
    description: "Cerrar el mes y ver el historial",
    href: "/finanzas/cierre",
  },
];

const TAB_CLASS =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full px-1.5 text-center text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function FinanceTabs({
  active,
  monthKey,
}: {
  active: FinanceTabKey;
  monthKey: string;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const isMoreActive = MORE_TABS.some((tab) => tab.key === active);
  const buildHref = (href: string) =>
    `${href}?mes=${encodeURIComponent(monthKey)}`;

  useEffect(() => {
    if (!moreOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [moreOpen]);

  return (
    <nav
      aria-label="Vistas del módulo Finanzas"
      className="flex flex-col gap-2"
    >
      <div className="flex w-full items-center justify-between gap-1 rounded-full bg-surface-variant p-1">
        {PRIMARY_TABS.map((tab) => {
          const isActive = tab.key === active;
          return (
            <Link
              key={tab.key}
              href={buildHref(tab.href)}
              prefetch={false}
              aria-current={isActive ? "page" : undefined}
              onClick={() => setMoreOpen(false)}
              className={cn(
                TAB_CLASS,
                isActive
                  ? "bg-primary text-on-primary"
                  : "bg-transparent text-on-surface-variant hover:text-on-surface",
              )}
            >
              <span className="text-label">{tab.label}</span>
            </Link>
          );
        })}
        <button
          ref={moreButtonRef}
          type="button"
          aria-expanded={moreOpen}
          aria-controls="finance-more-menu"
          onClick={() => setMoreOpen((open) => !open)}
          className={cn(
            TAB_CLASS,
            "gap-1",
            isMoreActive || moreOpen
              ? "bg-primary text-on-primary"
              : "bg-transparent text-on-surface-variant hover:text-on-surface",
          )}
        >
          <span className="text-label">Más</span>
          <ChevronDown
            className={cn(
              "size-3.5 shrink-0 transition-transform",
              moreOpen && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
      </div>

      {moreOpen ? (
        <div
          id="finance-more-menu"
          className="flex flex-col gap-1 rounded-xl border border-outline bg-surface p-2 shadow-[var(--overlay-shadow)]"
        >
          {MORE_TABS.map((tab) => {
            const isActive = tab.key === active;
            return (
              <Link
                key={tab.key}
                href={buildHref(tab.href)}
                prefetch={false}
                aria-current={isActive ? "page" : undefined}
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex min-h-11 flex-col justify-center gap-0.5 rounded-lg px-3 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  isActive
                    ? "bg-surface-variant text-on-surface"
                    : "text-on-surface hover:bg-surface-fog",
                )}
              >
                <span className="text-body-md text-on-surface">
                  {tab.label}
                </span>
                <span className="text-label text-on-surface-variant">
                  {tab.description}
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}
    </nav>
  );
}
