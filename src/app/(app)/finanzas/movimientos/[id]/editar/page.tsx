import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";

import { FinancePageHeader } from "@/components/finance/finance-header";
import { FinanceSkeleton } from "@/components/finance/finance-skeleton";
import { MovementForm } from "@/components/finance/movement-form";
import {
  getMovementById,
  getMovementFormData,
} from "@/lib/finance/data";
import { getBogotaTodayIso, getMonthKeyFromStart } from "@/lib/finance/dates";
import { requireFinancePage } from "@/lib/finance/page-access";
import { isValidUuid } from "@/lib/finance/validators";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Editar movimiento · Finanzas",
};

type EditarMovimientoPageProps = {
  params: Promise<{ id: string }>;
};

export default function EditarMovimientoPage({
  params,
}: EditarMovimientoPageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense
        fallback={
          <FinanceSkeleton message="Cargando el movimiento…" />
        }
      >
        <EditarMovimientoContent params={params} />
      </Suspense>
    </main>
  );
}

async function EditarMovimientoContent({
  params,
}: EditarMovimientoPageProps) {
  await requireFinancePage("editor");
  await io();

  const { id } = await params;
  const supabase = await createClient();
  const movement = isValidUuid(id) ? await getMovementById(supabase, id) : null;

  if (!movement) {
    redirect("/finanzas/movimientos?aviso=no-encontrado");
  }

  const monthKey = getMonthKeyFromStart(movement.month_start);

  if (movement.voided_at !== null) {
    redirect(
      `/finanzas/movimientos?mes=${encodeURIComponent(monthKey)}&aviso=anulado`,
    );
  }

  const data = await getMovementFormData(supabase, movement.month_start);
  if (!data.isOpen) {
    redirect(
      `/finanzas/movimientos?mes=${encodeURIComponent(monthKey)}&aviso=mes-cerrado`,
    );
  }

  const todayIso = getBogotaTodayIso();

  return (
    <>
      <FinancePageHeader
        backHref={`/finanzas/movimientos?mes=${encodeURIComponent(monthKey)}`}
        backLabel="Volver a movimientos"
        eyebrow={data.monthLabel}
        title="Editar movimiento"
        description="Actualiza los datos de un movimiento activo. El autor original se conserva."
      />
      <MovementForm
        mode="edit"
        data={data}
        todayIso={todayIso}
        initial={movement}
      />
    </>
  );
}
