import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";

import { StudySkeleton } from "@/components/study/study-skeleton";
import { StudyWorkspace, type StudyTab } from "@/components/study/study-workspace";
import { createClient } from "@/lib/supabase/server";
import { loadEstudioDashboard } from "@/lib/study/data";
import {
  addMonthsToStart,
  formatMonthLabel,
  getBogotaTodayIso,
  getMonthKeyFromStart,
  getMonthStartFromKey,
} from "@/lib/study/dates";
import { requireStudyPage } from "@/lib/study/page-access";

export const metadata: Metadata = {
  title: "Estudio bíblico",
};

type EstudioPageProps = {
  searchParams: Promise<{
    mes?: string | string[];
    tab?: string | string[];
    aviso?: string | string[];
  }>;
};

const AVISOS: Record<string, { message: string; tone: "info" | "success" }> = {
  "solo-admin": {
    message: "Solo el administrador puede gestionar el plan y las sesiones.",
    tone: "info",
  },
  "solo-editor": {
    message: "Solo un editor o el administrador puede crear o editar temas.",
    tone: "info",
  },
  "sin-permiso": {
    message: "No tienes acceso a esa sección del Estudio bíblico.",
    tone: "info",
  },
  "tema-creado": {
    message: "Tema guardado en la biblioteca.",
    tone: "success",
  },
};

export default function EstudioPage({ searchParams }: EstudioPageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          Estudio bíblico
        </h1>
        <p className="text-label text-on-surface-variant">
          Programa, biblioteca e historial
        </p>
      </header>

      <Suspense fallback={<StudySkeleton />}>
        <EstudioContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function EstudioContent({ searchParams }: EstudioPageProps) {
  const access = await requireStudyPage("lector");
  await io();

  const params = await searchParams;
  const requestedMonth = firstValue(params.mes);
  const monthStart =
    (requestedMonth ? getMonthStartFromKey(requestedMonth) : null) ??
    `${getBogotaTodayIso().slice(0, 7)}-01`;
  const monthKey = getMonthKeyFromStart(monthStart);
  const currentMonthKey = getBogotaTodayIso().slice(0, 7);
  const requestedTab = firstValue(params.tab);
  const initialTab: StudyTab =
    requestedTab === "biblioteca" || requestedTab === "historial"
      ? requestedTab
      : "programa";
  const avisoKey = firstValue(params.aviso);
  const avisoEntry = avisoKey ? (AVISOS[avisoKey] ?? null) : null;

  const supabase = await createClient();
  const dashboard = await loadEstudioDashboard({
    supabase,
    monthStart,
    isAdmin: access.isAdmin,
    canCreateTopics: access.canEditTopics,
  });

  return (
    <StudyWorkspace
      key={`${monthKey}:${initialTab}`}
      dashboard={dashboard}
      monthLabel={formatMonthLabel(monthStart)}
      monthKey={monthKey}
      prevMonthKey={getMonthKeyFromStart(addMonthsToStart(monthStart, -1))}
      nextMonthKey={getMonthKeyFromStart(addMonthsToStart(monthStart, 1))}
      currentMonthKey={currentMonthKey}
      initialTab={initialTab}
      aviso={avisoEntry?.message ?? null}
      avisoTone={avisoEntry?.tone ?? "info"}
    />
  );
}
