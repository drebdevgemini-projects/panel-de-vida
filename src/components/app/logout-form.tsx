"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFormStatus } from "react-dom";
import { CircleAlert, LoaderCircle, LogOut } from "lucide-react";

import { logoutAction } from "@/app/actions/auth/logout";
import { Button } from "@/components/ui/button";
import {
  clearFinanceOperationsByUser,
  listPendingFinanceOperations,
} from "@/lib/finance/offline/offline-store";
import { countPendingOperations } from "@/lib/finance/offline-types";

const TODAY_CACHE_NAME = "panel-familiar-today-v1";
const STUDY_CACHE_NAME = "panel-familiar-study-v1";
const SCHEDULE_CACHE_NAME = "panel-familiar-schedule-v1";
const FINANCE_CACHE_NAME = "panel-familiar-finance-v1";

function clearOfflineModuleCaches() {
  try {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.controller?.postMessage("CLEAR_MODULE_CACHES");
    }
  } catch {
    // La limpieza de caché no debe impedir cerrar sesión.
  }
  try {
    if ("caches" in window) {
      void caches.delete(TODAY_CACHE_NAME);
      void caches.delete(STUDY_CACHE_NAME);
      void caches.delete(SCHEDULE_CACHE_NAME);
      void caches.delete(FINANCE_CACHE_NAME);
    }
  } catch {
    // La limpieza de caché no debe impedir cerrar sesión.
  }
}

function LogoutSubmitButton() {
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant="outline"
      disabled={pending}
      className="h-11 border-primary bg-surface px-4 text-on-surface"
    >
      {pending ? (
        <LoaderCircle
          className="size-4 animate-spin"
          aria-hidden="true"
        />
      ) : (
        <LogOut className="size-4" aria-hidden="true" />
      )}
      <span className="text-label">
        {pending ? "Cerrando sesión…" : "Cerrar sesión"}
      </span>
    </Button>
  );
}

export function LogoutForm({ userId }: { userId?: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);
  const [pendingFinanceCount, setPendingFinanceCount] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let active = true;
    void listPendingFinanceOperations(userId).then((operations) => {
      if (!active) {
        return;
      }
      const counts = countPendingOperations(operations);
      const total = counts.pending + counts.rejected;
      setPendingFinanceCount(total);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const finishLogoutCleanup = async () => {
    if (userId) {
      await clearFinanceOperationsByUser(userId);
    }
    clearOfflineModuleCaches();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (pendingFinanceCount > 0 && !confirmedRef.current) {
      event.preventDefault();
      setConfirmOpen(true);
      return;
    }
    clearOfflineModuleCaches();
    if (userId) {
      void clearFinanceOperationsByUser(userId);
    }
  };

  const handleConfirm = async () => {
    setDiscarding(true);
    confirmedRef.current = true;
    await finishLogoutCleanup();
    setDiscarding(false);
    setConfirmOpen(false);
    formRef.current?.requestSubmit();
  };

  const handleCancel = () => {
    confirmedRef.current = false;
    setConfirmOpen(false);
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col items-end gap-3">
      <form
        ref={formRef}
        action={logoutAction}
        onSubmit={handleSubmit}
        className="flex w-full justify-end"
      >
        <LogoutSubmitButton />
      </form>

      {confirmOpen ? (
        <div
          role="alertdialog"
          aria-labelledby="logout-pendientes-titulo"
          aria-describedby="logout-pendientes-descripcion"
          className="flex w-full flex-col gap-3 rounded-xl border border-outline bg-surface p-4"
        >
          <div className="flex items-start gap-2">
            <CircleAlert
              className="mt-0.5 size-4 shrink-0 text-destructive"
              aria-hidden="true"
            />
            <div className="flex min-w-0 flex-col gap-1">
              <h3
                id="logout-pendientes-titulo"
                className="text-body-md text-on-surface"
              >
                Tienes {pendingFinanceCount}{" "}
                {pendingFinanceCount === 1
                  ? "cambio sin sincronizar"
                  : "cambios sin sincronizar"}
              </h3>
              <p
                id="logout-pendientes-descripcion"
                className="text-label text-pretty text-on-surface-variant"
              >
                Si cierras sesión se descartarán en este dispositivo. Para
                conservarlos, vuelve a Finanzas y espera a que se sincronicen
                con internet.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={discarding}
              className="h-11 w-full bg-finance-rejected text-finance-rejected-fg hover:opacity-90"
            >
              {discarding ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              <span className="text-label">
                {discarding
                  ? "Cerrando sesión…"
                  : "Sí, cerrar sesión y descartar"}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleCancel}
              disabled={discarding}
              className="h-11 w-full border-primary bg-surface text-on-surface"
            >
              <span className="text-label">Cancelar</span>
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
