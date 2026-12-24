import Link from "next/link";

export type FinanceTabKey =
  | "resumen"
  | "presupuesto"
  | "movimientos"
  | "cuentas"
  | "deudas"
  | "cierre"
  | "reportes"
  | "categorias";

const FINANCE_TABS: ReadonlyArray<{
  key: FinanceTabKey;
  label: string;
  href: string;
}> = [
  { key: "resumen", label: "Resumen", href: "/finanzas" },
  { key: "presupuesto", label: "Presupuesto", href: "/finanzas/presupuesto" },
  { key: "movimientos", label: "Movimientos", href: "/finanzas/movimientos" },
  { key: "cuentas", label: "Cuentas", href: "/finanzas/cuentas" },
  { key: "deudas", label: "Deudas", href: "/finanzas/deudas" },
  { key: "cierre", label: "Cierre", href: "/finanzas/cierre" },
  { key: "reportes", label: "Reportes", href: "/finanzas/reportes" },
  { key: "categorias", label: "Categorías", href: "/finanzas/categorias" },
];

export function FinanceTabs({
  active,
  monthKey,
}: {
  active: FinanceTabKey;
  monthKey: string;
}) {
  return (
    <nav
      aria-label="Vistas del módulo Finanzas"
      className="-mx-5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div className="flex w-max gap-1 rounded-full bg-surface-variant p-1">
        {FINANCE_TABS.map((tab) => {
          const isActive = tab.key === active;
          const href = `${tab.href}?mes=${encodeURIComponent(monthKey)}`;

          return (
            <Link
              key={tab.key}
              href={href}
              prefetch={false}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full px-4 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isActive
                  ? "bg-primary text-on-primary"
                  : "bg-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <span className="text-label">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
