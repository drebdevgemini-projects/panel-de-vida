import Link from "next/link";
import { ArrowRight, Wallet } from "lucide-react";

import { formatCop } from "@/lib/finance/money";
import type { TodayFinanceSummary } from "@/lib/finance/types";

export function TodayFinanceSummaryCard({
  summary,
}: {
  summary: TodayFinanceSummary;
}) {
  return (
    <section aria-labelledby="hoy-finanzas-titulo">
      <article className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2
              id="hoy-finanzas-titulo"
              className="text-label text-on-surface-variant"
            >
              Finanzas · {summary.monthLabel}
            </h2>
            <span className="font-heading text-heading break-words text-on-surface tabular-nums">
              {formatCop(summary.availableBalance)}
            </span>
            <span className="text-label text-on-surface-variant">
              Saldo disponible del mes
            </span>
          </div>
          <span
            aria-hidden="true"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-on-surface"
          >
            <Wallet className="size-5" />
          </span>
        </div>

        <Link
          href="/finanzas"
          prefetch={false}
          className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="text-label">Abrir Finanzas</span>
          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      </article>
    </section>
  );
}
