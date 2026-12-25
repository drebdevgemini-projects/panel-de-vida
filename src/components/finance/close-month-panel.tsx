"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  Lock,
  LockKeyhole,
} from "lucide-react";

import { closeMonthAction } from "@/app/actions/finance/close-month";
import { Button } from "@/components/ui/button";
import {
  getMonthEndIso,
  getMonthKeyFromStart,
} from "@/lib/finance/dates";
import {
  INITIAL_FINANCE_ACTION_STATE,
  type FinanceActionState,
} from "@/lib/finance/errors";

import {
  financeFieldErrorClassName,
  financeInputClassName,
  financeLabelClassName,
} from "./form-styles";
import { useFinanceOffline } from "./finance-offline-provider";

function createClientId(): string {
  return crypto.randomUUID();
}

function getDefaultCloseDate(
  monthStart: string,
  todayIso: string,
): string {
  const monthEnd = getMonthEndIso(monthStart);
  if (todayIso < monthStart) {
    return monthStart;
  }
  if (todayIso > monthEnd) {
    return monthEnd;
  }
  return todayIso;
}

export function CloseMonthPanel({
  monthStart,
  monthLabel,
  nextMonthLabel,
  todayIso,
  isOpen,
  isAdmin,
}: {
  monthStart: string;
  monthLabel: string;
  nextMonthLabel: string;
  todayIso: string;
  isOpen: boolean;
  isAdmin: boolean;
}) {
  const [closeDate, setCloseDate] = useState(() =>
    getDefaultCloseDate(monthStart, todayIso),
  );
  const [confirmed, setConfirmed] = useState(false);
  const { online, pendingCount } = useFinanceOffline();
  const hasPendingChanges = pendingCount > 0;
  const closeBlocked = !online || hasPendingChanges;
  const closeBlockedMessage = !online
    ? "Sin conexión: el cierre de mes requiere internet y no se encola. Tu confirmación no se envió."
    : hasPendingChanges
      ? `Tienes ${pendingCount} ${pendingCount === 1 ? "cambio pendiente" : "cambios pendientes"} de sincronizar. Conéctate y espera a que se sincronicen antes de cerrar el mes; tu confirmación no se envió.`
      : null;

  const [state, formAction, isPending] = useActionState<
    FinanceActionState,
    FormData
  >(
    async (previous, formData) => {
      if (
        (typeof navigator !== "undefined" && navigator.onLine === false) ||
        pendingCount > 0
      ) {
        return {
          ...INITIAL_FINANCE_ACTION_STATE,
          status: "error",
          message:
            pendingCount > 0
              ? "Espera a sincronizar los cambios pendientes antes de cerrar el mes. Tu confirmación no se envió."
              : "Necesitas conexión para cerrar el mes. El cierre no se puede hacer sin internet; tu selección no se envió.",
        } satisfies FinanceActionState;
      }
      formData.set("clientMutationId", createClientId());
      return closeMonthAction(previous, formData);
    },
    INITIAL_FINANCE_ACTION_STATE,
  );

  const monthEnd = getMonthEndIso(monthStart);
  const maxDate = todayIso < monthEnd ? todayIso : monthEnd;
  const nextMonthStart = state.nextMonth
    ? state.nextMonth
    : null;
  const nextMonthKey = nextMonthStart
    ? getMonthKeyFromStart(nextMonthStart)
    : null;

  if (!isOpen) {
    return (
      <section
        aria-labelledby="cierre-estado-titulo"
        className="flex flex-col gap-3 rounded-xl bg-card-neutral p-4"
      >
        <h2
          id="cierre-estado-titulo"
          className="flex items-center gap-2 font-heading text-heading-sm text-on-surface"
        >
          <Lock className="size-5 shrink-0" aria-hidden="true" />
          <span>{monthLabel} está cerrado</span>
        </h2>
        <p className="text-label text-pretty text-on-surface-variant">
          El cierre es definitivo: un mes cerrado nunca se reabre y no puede
          cerrarse dos veces. Puedes consultar el resumen congelado y el
          historial en Reportes.
        </p>
        <Link
          href="/finanzas/reportes"
          prefetch={false}
          className="inline-flex min-h-11 w-fit items-center justify-center rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="text-label">Ir a reportes</span>
        </Link>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section
        aria-labelledby="cierre-solo-admin-titulo"
        className="flex flex-col gap-2 rounded-xl bg-card-neutral p-4"
      >
        <h2
          id="cierre-solo-admin-titulo"
          className="flex items-center gap-2 font-heading text-heading-sm text-on-surface"
        >
          <LockKeyhole className="size-5 shrink-0" aria-hidden="true" />
          <span>Solo el administrador puede cerrar el mes</span>
        </h2>
        <p className="text-label text-pretty text-on-surface-variant">
          Esta vista es informativa para tu rol. El cierre lo confirma el
          administrador y, al hacerlo, los movimientos de {monthLabel} pasan a
          solo lectura.
        </p>
      </section>
    );
  }

  if (state.status === "success" && state.message) {
    return (
      <section
        aria-labelledby="cierre-exito-titulo"
        className="flex flex-col gap-4 rounded-xl bg-card-neutral p-4"
      >
        <div role="status" aria-live="polite" className="flex items-start gap-3">
          <CircleCheck
            className="mt-0.5 size-5 shrink-0 text-on-surface"
            aria-hidden="true"
          />
          <div className="flex flex-col gap-1">
            <h2
              id="cierre-exito-titulo"
              className="font-heading text-heading-sm text-balance text-on-surface"
            >
              {monthLabel} cerrado
            </h2>
            <p className="text-label text-pretty text-on-surface-variant">
              {state.message}
              {nextMonthLabel
                ? ` ${nextMonthLabel} quedó abierto con los ajustes por exceso.`
                : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {nextMonthKey ? (
            <Link
              href={`/finanzas?mes=${encodeURIComponent(nextMonthKey)}`}
              prefetch={false}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-primary bg-primary px-4 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-label">Ir al mes siguiente</span>
            </Link>
          ) : null}
          <Link
            href={`/finanzas/reportes?mes=${encodeURIComponent(getMonthKeyFromStart(monthStart))}`}
            prefetch={false}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-primary bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="text-label">Ver reportes del mes</span>
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="cerrar-mes-titulo"
      className="flex flex-col gap-4 rounded-xl bg-card-neutral p-4"
    >
      <div className="flex flex-col gap-1">
        <h2
          id="cerrar-mes-titulo"
          className="font-heading text-heading-sm text-on-surface"
        >
          Cerrar {monthLabel}
        </h2>
        <p className="text-label text-pretty text-on-surface-variant">
          Elige la fecha de cierre dentro de {monthLabel}, no posterior a hoy en
          hora de Bogotá. Al confirmar se registra el cierre inmutable, los
          sobrantes pasan a Ahorro y {nextMonthLabel} se abre con los ajustes
          por exceso.
        </p>
      </div>

      <form
        action={formAction}
        noValidate
        aria-busy={isPending}
        className="flex flex-col gap-4"
      >
        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="text-pretty">{state.message}</p>
          </div>
        ) : null}

        <input type="hidden" name="monthStart" value={monthStart} />

        <div className="flex flex-col gap-2">
          <label htmlFor="cierre-fecha" className={financeLabelClassName}>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
              <span>Fecha de cierre</span>
            </span>
          </label>
          <input
            id="cierre-fecha"
            name="closeDate"
            type="date"
            value={closeDate}
            min={monthStart}
            max={maxDate}
            onChange={(event) => setCloseDate(event.target.value)}
            aria-invalid={state.fieldErrors.closeDate ? true : undefined}
            aria-describedby={
              state.fieldErrors.closeDate ? "cierre-fecha-error" : "cierre-fecha-ayuda"
            }
            className={financeInputClassName}
          />
          {state.fieldErrors.closeDate ? (
            <p
              id="cierre-fecha-error"
              role="alert"
              className={financeFieldErrorClassName}
            >
              {state.fieldErrors.closeDate}
            </p>
          ) : (
            <p
              id="cierre-fecha-ayuda"
              className="text-label text-pretty text-on-surface-variant"
            >
              Debe estar entre el {monthStart} y el {maxDate} (hoy en Bogotá).
            </p>
          )}
        </div>

        <label className="flex min-h-11 items-start gap-3 rounded-md bg-surface p-3">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="mt-1 size-5 shrink-0 accent-[var(--primary)]"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-body-md text-on-surface">
              Confirmo que quiero cerrar {monthLabel}
            </span>
            <span className="text-label text-pretty text-on-surface-variant">
              Entiendo que el cierre es irreversible, que el mes no se puede
              reabrir y que sus movimientos quedarán en solo lectura.
            </span>
          </span>
        </label>

        {closeBlocked && closeBlockedMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="text-pretty">{closeBlockedMessage}</p>
          </div>
        ) : null}

        <Button
          type="submit"
          disabled={
            isPending || !confirmed || closeDate === "" || closeBlocked
          }
          className="h-12 w-full"
        >
          {isPending ? (
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
          ) : (
            <Lock className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span className="text-body-md">
            {isPending ? "Cerrando…" : `Cerrar ${monthLabel}`}
          </span>
        </Button>

        <div className="flex items-start gap-2 rounded-md bg-accent px-4 py-3 text-label text-on-accent">
          <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">
            Al cerrar {monthLabel}, sus movimientos quedan en solo lectura.
            Podrás consultarlos en cualquier momento. Esta acción requiere
            conexión.
          </p>
        </div>
      </form>
    </section>
  );
}
