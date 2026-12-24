import Link from "next/link";

import {
  SCHEDULE_MODULE_TABS,
  type ScheduleModuleTab,
} from "@/lib/schedule/catalog";

export function ModuleTabs({
  active,
  weekParam,
}: {
  active: ScheduleModuleTab;
  weekParam?: string;
}) {
  return (
    <nav
      aria-label="Vistas del módulo Horario"
      className="grid grid-cols-3 gap-1 rounded-full bg-surface-variant p-1"
    >
      {SCHEDULE_MODULE_TABS.map((tab) => {
        const isActive = tab.key === active;
        const href =
          tab.key === "semana" && weekParam
            ? `${tab.href}?semana=${encodeURIComponent(weekParam)}`
            : tab.href;

        return (
          <Link
            key={tab.key}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex min-h-11 items-center justify-center rounded-full px-3 text-center text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              isActive
                ? "bg-primary text-on-primary"
                : "bg-transparent text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className="text-label">{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
