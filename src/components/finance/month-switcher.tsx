"use client";

import { useId } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

import type { FinanceMonthOption } from "@/lib/finance/types";

const arrowClassName =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-variant text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const arrowDisabledClassName =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-variant text-disabled-ink opacity-60";

export function MonthSwitcher({
  months,
  currentMonthKey,
}: {
  months: readonly FinanceMonthOption[];
  currentMonthKey: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const selectId = useId();

  const ordered = [...months].sort((a, b) =>
    a.monthStart.localeCompare(b.monthStart),
  );
  const currentIndex = ordered.findIndex(
    (month) => month.monthKey === currentMonthKey,
  );
  const previous = currentIndex > 0 ? ordered[currentIndex - 1] : null;
  const next =
    currentIndex >= 0 && currentIndex < ordered.length - 1
      ? ordered[currentIndex + 1]
      : null;

  const hrefFor = (monthKey: string) =>
    `${pathname}?mes=${encodeURIComponent(monthKey)}`;

  return (
    <div className="flex items-center gap-2">
      {previous ? (
        <Link
          href={hrefFor(previous.monthKey)}
          prefetch={false}
          aria-label="Mes anterior"
          className={arrowClassName}
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
      ) : (
        <span aria-hidden="true" className={arrowDisabledClassName}>
          <ChevronLeft className="size-5" />
        </span>
      )}

      <div className="flex min-w-0 flex-1 justify-center">
        <label htmlFor={selectId} className="sr-only">
          Mes del presupuesto
        </label>
        <select
          id={selectId}
          value={currentMonthKey}
          onChange={(event) => {
            const value = event.target.value;
            if (value && value !== currentMonthKey) {
              router.push(hrefFor(value));
            }
          }}
          className="min-h-11 max-w-full truncate rounded-full bg-surface-variant px-4 text-center text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {ordered.map((month) => (
            <option key={month.monthKey} value={month.monthKey}>
              {month.label} · {month.isOpen ? "Abierto" : "Cerrado"}
            </option>
          ))}
        </select>
      </div>

      {next ? (
        <Link
          href={hrefFor(next.monthKey)}
          prefetch={false}
          aria-label="Mes siguiente"
          className={arrowClassName}
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </Link>
      ) : (
        <span aria-hidden="true" className={arrowDisabledClassName}>
          <ChevronRight className="size-5" />
        </span>
      )}
    </div>
  );
}
