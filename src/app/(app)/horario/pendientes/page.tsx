import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";

import { ModuleTabs } from "@/components/schedule/module-tabs";
import { PendingList } from "@/components/schedule/pending-list";
import { ScheduleHeader } from "@/components/schedule/schedule-header";
import { ScheduleSkeleton } from "@/components/schedule/schedule-skeleton";
import { loadPendingData } from "@/lib/schedule/data";
import { getBogotaTodayIso } from "@/lib/schedule/dates";
import { requireSchedulePage } from "@/lib/schedule/page-access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Pendientes — Horario semanal",
};

export default function HorarioPendientesPage() {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<ScheduleSkeleton />}>
        <HorarioPendientesContent />
      </Suspense>
    </main>
  );
}

async function HorarioPendientesContent() {
  const access = await requireSchedulePage("lector");
  await io();

  const todayIso = getBogotaTodayIso();
  const supabase = await createClient();
  const pendingData = await loadPendingData({
    supabase,
    todayIso,
  });

  return (
    <>
      <div className="flex flex-col gap-3">
        <ScheduleHeader
          title="Pendientes"
          subtitle="Sin fecha o sin cumplir para pasar a un día"
          canCreate={access.canEditSchedule}
        />
        <ModuleTabs active="pendientes" />
      </div>

      <PendingList
        data={pendingData}
        canEditSchedule={access.canEditSchedule}
      />
    </>
  );
}
