import type { Metadata } from "next";
import { Suspense } from "react";
import { CircleAlert } from "lucide-react";
import { io } from "next/cache";

import { DebtsPanel } from "@/components/finance/debts-panel";
import { FinanceHeader } from "@/components/finance/finance-header";
import { FinanceSkeleton } from "@/components/finance/finance-skeleton";
import { FinanceTabs } from "@/components/finance/finance-tabs";
import {
  ensureCurrentFinanceMonth,
  getDebtsData,
  loadFinanceMonths,
  resolveFinanceMonthStart,
} from "@/lib/finance/data";
import { getMonthKeyFromStart } from "@/lib/finance/dates";
import { requireFinancePage } from "@/lib/finance/page-access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Deudas · Finanzas",
};

type DeudasPageProps = {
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

export default function DeudasPage({ searchParams }: DeudasPageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<FinanceSkeleton />}>
        <DeudasContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function DeudasContent({ searchParams }: DeudasPageProps) {
  const access = await requireFinancePage("lector");
  await io();

  const params = await searchParams;
  const supabase = await createClient();
  await ensureCurrentFinanceMonth(supabase);
  const months = await loadFinanceMonths(supabase);
  const monthStart = resolveFinanceMonthStart(months, firstValue(params.mes));
  const data = await getDebtsData(supabase);
  const monthKey = getMonthKeyFromStart(monthStart);
  const openMonth = months.find((month) => month.status === "abierto");
  const openMonthKey = openMonth
    ? getMonthKeyFromStart(openMonth.month_start)
    : null;
  const avisoKey = firstValue(params.aviso);
  const aviso = avisoKey ? (AVISOS[avisoKey] ?? null) : null;

  return (
    <>
      <div className="flex flex-col gap-4">
        <FinanceHeader
          monthStart={monthStart}
          status={
            months.find((month) => month.month_start === monthStart)?.status ??
            "abierto"
          }
          canEdit={access.canEdit}
          title="Deudas"
          subtitle="Saldos pendientes e historial de abonos · COP"
        />
        <FinanceTabs active="deudas" monthKey={monthKey} />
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

      <DebtsPanel
        data={data}
        canEdit={access.canEdit}
        openMonthKey={openMonthKey}
      />
    </>
  );
}
