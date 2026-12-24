import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { ArrowLeft } from "lucide-react";

import { ActivityForm } from "@/components/schedule/activity-form";
import { ScheduleSkeleton } from "@/components/schedule/schedule-skeleton";
import { loadActivityFormContext } from "@/lib/schedule/data";
import { getBogotaTodayIso } from "@/lib/schedule/dates";
import { requireSchedulePage } from "@/lib/schedule/page-access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Nueva actividad",
};

export default function NuevaActividadPage() {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<ScheduleSkeleton />}>
        <NuevaActividadContent />
      </Suspense>
    </main>
  );
}

async function NuevaActividadContent() {
  await requireSchedulePage("editor");
  await io();

  const todayIso = getBogotaTodayIso();
  const supabase = await createClient();
  const context = await loadActivityFormContext({
    supabase,
    todayIso,
  });

  if (!context) {
    return null;
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b border-outline pb-3">
        <Link
          href="/horario"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full pr-3 text-label text-on-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span className="text-label">Horario</span>
        </Link>
        <span className="text-label text-on-surface-variant">Nueva</span>
      </div>

      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          Nueva actividad
        </h1>
        <p className="text-label text-on-surface-variant">
          Horario compartido de la familia
        </p>
      </header>

      <ActivityForm mode="create" context={context} cancelHref="/horario" />
    </>
  );
}
