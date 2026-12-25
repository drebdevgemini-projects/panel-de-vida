import type { Metadata } from "next";
import { Suspense } from "react";
import { CircleAlert } from "lucide-react";
import { io } from "next/cache";

import { CloseMonthPanel } from "@/components/finance/close-month-panel";
import { ClosureSummary } from "@/components/finance/closure-summary";
import { FinanceHeader } from "@/components/finance/finance-header";
import { FinanceSkeleton } from "@/components/finance/finance-skeleton";
import { FinanceTabs } from "@/components/finance/finance-tabs";
import { MonthSwitcher } from "@/components/finance/month-switcher";
import {
  ensureCurrentFinanceMonth,
  getClosingData,
  loadFinanceMonths,
  resolveFinanceMonthStart,
  toFinanceMonthOptions,
} from "@/lib/finance/data";
import { formatMonthLabel, getMonthKeyFromStart } from "@/lib/finance/dates";
import { requireFinancePage } from "@/lib/finance/page-access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Cierre de mes · Finanzas",
};

type CierrePageProps = {
  searchParams: Promise<{
    mes?: string | string[];
    aviso?: string | string[];
  }>;
};

const AVISOS: Record<string, string> = {
  "solo-editor":
    "Solo un editor o el administrador puede modificar las Finanzas del hogar.",
  "solo-admin": "Solo el administrador puede cerrar el mes.",
  "sin-permiso": "No tienes acceso a esa sección de Finanzas.",
};

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function CierrePage({ searchParams }: CierrePageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<FinanceSkeleton />}>
        <CierreContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CierreContent({ searchParams }: CierrePageProps) {
  const access = await requireFinancePage("lector");
  await io();

  const params = await searchParams;
  const supabase = await createClient();
  await ensureCurrentFinanceMonth(supabase);
  const months = await loadFinanceMonths(supabase);
  const monthStart = resolveFinanceMonthStart(months, firstValue(params.mes));
  const monthOptions = toFinanceMonthOptions(months);
  const data = await getClosingData(supabase, monthStart);
  const monthKey = getMonthKeyFromStart(data.monthStart);
  const nextMonthLabel = formatMonthLabel(data.nextMonthStart);
  const avisoKey = firstValue(params.aviso);
  const aviso = avisoKey ? (AVISOS[avisoKey] ?? null) : null;

  return (
    <>
      <div className="flex flex-col gap-4">
        <FinanceHeader
          monthStart={data.monthStart}
          status={data.status}
          canEdit={access.canEdit}
          title="Cierre de mes"
          subtitle={`Cierre de ${data.monthLabel} · COP`}
        />
        <FinanceTabs active="cierre" monthKey={monthKey} />
        <MonthSwitcher months={monthOptions} currentMonthKey={monthKey} />
      </div>

      {aviso ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-on-surface"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">{aviso}</p>
        </div>
      ) : null}

      <ClosureSummary data={data} />

      <CloseMonthPanel
        monthStart={data.monthStart}
        monthLabel={data.monthLabel}
        nextMonthLabel={nextMonthLabel}
        todayIso={data.todayIso}
        isOpen={!data.isClosed}
        isAdmin={access.isAdmin}
      />
    </>
  );
}
