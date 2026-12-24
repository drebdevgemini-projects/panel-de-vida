import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CircleAlert,
  House,
  ShieldCheck,
  Wallet,
} from "lucide-react";

import { formatFechaLarga } from "@/lib/app/fecha";
import { getPanelContext } from "@/lib/app/panel-context";
import {
  getAccessLabel,
  type AppModule,
} from "@/lib/auth/module-access";
import { TodayActivitiesSection } from "@/components/schedule/today-activities";
import { TodayFinanceSummaryCard } from "@/components/finance/today-finance-summary";
import { getTodayFinanceSummary } from "@/lib/finance/data";
import { loadTodaySchedule } from "@/lib/schedule/data";
import { getBogotaTodayIso } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Hoy",
};

type HoyPageProps = {
  searchParams: Promise<{ aviso?: string | string[] }>;
};

const MODULE_ICONS = {
  horario: CalendarDays,
  finanzas: Wallet,
  estudio: BookOpen,
} as const satisfies Record<AppModule, typeof CalendarDays>;

export default function HoyPage({ searchParams }: HoyPageProps) {
  return (
    <main className="flex flex-1 flex-col gap-6 px-5 pt-2 pb-6">
      <header className="flex flex-col gap-1">
        <Suspense fallback={<span className="h-5" aria-hidden="true" />}>
          <FechaActual />
        </Suspense>
        <h1 className="font-heading text-heading-lg text-balance text-foreground">
          Hoy en familia
        </h1>
      </header>

      <Suspense fallback={null}>
        <AvisoPermisos searchParams={searchParams} />
      </Suspense>

      <Suspense fallback={<ContenidoSkeleton />}>
        <ContenidoHoy />
      </Suspense>
    </main>
  );
}

async function FechaActual() {
  await io();
  return (
    <p className="text-label text-on-surface-variant">{formatFechaLarga()}</p>
  );
}

async function AvisoPermisos({
  searchParams,
}: {
  searchParams: HoyPageProps["searchParams"];
}) {
  const { aviso } = await searchParams;

  if (aviso !== "sin-permiso") {
    return null;
  }

  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-on-surface"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p className="text-pretty">Tus permisos fueron actualizados.</p>
    </div>
  );
}

async function ContenidoHoy() {
  const { profile, modules } = await getPanelContext();
  const horarioModule = modules.find((item) => item.key === "horario");

  let todayActivities = null;
  if (horarioModule) {
    await io();
    const todayIso = getBogotaTodayIso();
    const supabase = await createClient();
    todayActivities = await loadTodaySchedule({
      supabase,
      todayIso,
      profileId: profile.id,
      canEditSchedule: profile.is_admin || horarioModule.access === "editor",
    });
  }

  const finanzasModule = modules.find((item) => item.key === "finanzas");

  let todayFinance = null;
  if (finanzasModule) {
    await io();
    const financeSupabase = await createClient();
    todayFinance = await getTodayFinanceSummary(financeSupabase);
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      {todayFinance !== null ? (
        <TodayFinanceSummaryCard summary={todayFinance} />
      ) : null}

      {todayActivities !== null ? (
        <TodayActivitiesSection items={todayActivities} />
      ) : null}

      {modules.length === 0 ? (
        <EstadoVacio />
      ) : (
        <section
          aria-labelledby="modulos-titulo"
          className="flex flex-col gap-3"
        >
          <h2 id="modulos-titulo" className="text-body-lg text-on-surface">
            Tus módulos
          </h2>
          <ul className="flex flex-col gap-3">
            {modules.map((module) => {
              const Icon = MODULE_ICONS[module.key];
              return (
                <li key={module.key}>
                  <article className="flex items-start gap-3 rounded-xl bg-card-neutral p-5">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-on-surface">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <h3 className="text-body-lg text-on-surface">
                        {module.label}
                      </h3>
                      <p className="text-caption text-pretty text-muted-foreground">
                        {module.description}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="rounded-full bg-surface px-2.5 py-1 text-label text-on-surface-variant">
                          {getAccessLabel(module.access)}
                        </span>
                        {module.key === "horario" ? (
                          <Link
                            href="/horario"
                            prefetch={false}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-3 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <span>Abrir Horario semanal</span>
                            <ArrowRight
                              className="size-4"
                              aria-hidden="true"
                            />
                          </Link>
                        ) : module.key === "estudio" ? (
                          <Link
                            href="/estudio"
                            prefetch={false}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-3 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <span>Abrir Estudio bíblico</span>
                            <ArrowRight
                              className="size-4"
                              aria-hidden="true"
                            />
                          </Link>
                        ) : (
                          <Link
                            href="/finanzas"
                            prefetch={false}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-3 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <span>Abrir Finanzas</span>
                            <ArrowRight
                              className="size-4"
                              aria-hidden="true"
                            />
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {profile.is_admin ? <AccesoAdmin /> : null}
    </div>
  );
}

function EstadoVacio() {
  return (
    <section
      aria-labelledby="sin-modulos-titulo"
      className="flex flex-col gap-3 rounded-xl bg-card-accent p-6 text-card-accent-fg"
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-surface/60">
        <House className="size-5" aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-1.5">
        <h2
          id="sin-modulos-titulo"
          className="font-heading text-heading-sm text-balance"
        >
          Aún no tienes módulos asignados
        </h2>
        <p className="text-body-md text-pretty">
          Pídele al administrador del hogar que te asigne acceso a los módulos
          que necesitas. Cuando lo haga, aparecerán aquí.
        </p>
      </div>
    </section>
  );
}

function AccesoAdmin() {
  return (
    <section aria-labelledby="admin-titulo">
      <Link
        href="/admin/usuarios"
        className="flex min-h-11 items-center gap-3 rounded-xl bg-card-accent p-5 text-card-accent-fg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id="admin-titulo" className="text-body-lg">
            Usuarios y permisos
          </h2>
          <span className="text-label">
            Crea cuentas, asigna permisos y restablece claves.
          </span>
        </span>
        <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
      </Link>
    </section>
  );
}

function ContenidoSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-1 flex-col gap-3"
    >
      <span className="sr-only">Cargando tus módulos…</span>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <div className="h-6 w-32 animate-pulse rounded-full bg-surface-variant" />
        <div className="h-28 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-28 animate-pulse rounded-xl bg-surface-variant" />
      </div>
    </div>
  );
}
