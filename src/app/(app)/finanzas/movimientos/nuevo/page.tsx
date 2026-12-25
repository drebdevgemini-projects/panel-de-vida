import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";

import { FinancePageHeader } from "@/components/finance/finance-header";
import { FinanceSkeleton } from "@/components/finance/finance-skeleton";
import { MovementForm } from "@/components/finance/movement-form";
import {
  ensureCurrentFinanceMonth,
  getMovementFormData,
  loadFinanceMonths,
  resolveFinanceMonthStart,
} from "@/lib/finance/data";
import { getBogotaTodayIso, getMonthKeyFromStart } from "@/lib/finance/dates";
import { requireFinancePage } from "@/lib/finance/page-access";
import { isValidUuid } from "@/lib/finance/validators";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Nuevo movimiento · Finanzas",
};

type NuevoMovimientoPageProps = {
  searchParams: Promise<{
    mes?: string | string[];
    tipo?: string | string[];
    deuda?: string | string[];
  }>;
};

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function NuevoMovimientoPage({
  searchParams,
}: NuevoMovimientoPageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<FinanceSkeleton message="Cargando el formulario de movimiento…" />}>
        <NuevoMovimientoContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function NuevoMovimientoContent({
  searchParams,
}: NuevoMovimientoPageProps) {
  await requireFinancePage("editor");
  await io();

  const params = await searchParams;
  const supabase = await createClient();
  await ensureCurrentFinanceMonth(supabase);
  const months = await loadFinanceMonths(supabase);
  const monthStart = resolveFinanceMonthStart(months, firstValue(params.mes));
  const data = await getMovementFormData(supabase, monthStart);
  const monthKey = getMonthKeyFromStart(data.monthStart);

  if (!data.isOpen) {
    redirect(
      `/finanzas/movimientos?mes=${encodeURIComponent(monthKey)}&aviso=mes-cerrado`,
    );
  }

  const todayIso = getBogotaTodayIso();
  const tipo = firstValue(params.tipo);
  const deuda = firstValue(params.deuda);
  const initialKind =
    tipo === "pago_deuda" ||
    tipo === "ingreso" ||
    tipo === "transferencia" ||
    tipo === "gasto"
      ? tipo
      : undefined;
  const initialDebtId =
    deuda && isValidUuid(deuda) && data.debts.some((view) => view.debt.id === deuda)
      ? deuda
      : undefined;

  return (
    <>
      <FinancePageHeader
        backHref={`/finanzas/movimientos?mes=${encodeURIComponent(monthKey)}`}
        backLabel="Volver a movimientos"
        eyebrow={data.monthLabel}
        title="Nuevo movimiento"
        description="Registra un ingreso, gasto, transferencia o pago de deuda del mes."
      />
      <MovementForm
        mode="create"
        data={data}
        todayIso={todayIso}
        initialKind={initialKind}
        initialDebtId={initialDebtId}
      />
    </>
  );
}
