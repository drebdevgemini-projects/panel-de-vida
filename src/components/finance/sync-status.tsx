"use client";

import { useState } from "react";
import {
  CircleAlert,
  CloudOff,
  RefreshCw,
  Trash2,
  WifiOff,
} from "lucide-react";

import type { FinanceOfflineOperationName } from "@/lib/finance/offline-types";

import { useFinanceOffline } from "./finance-offline-provider";

const OPERATION_LABELS: Record<FinanceOfflineOperationName, string> = {
  create_category: "Crear categoría",
  update_category: "Renombrar categoría",
  archive_category: "Archivar categoría",
  set_budget: "Guardar presupuesto",
  copy_previous_budget: "Copiar presupuesto anterior",
  create_account: "Crear cuenta o ahorro",
  update_account: "Editar cuenta o ahorro",
  archive_account: "Archivar cuenta o ahorro",
  create_debt: "Crear deuda",
  update_debt: "Editar deuda",
  create_movement: "Registrar movimiento",
  update_movement: "Editar movimiento",
  void_movement: "Anular movimiento",
};

const STATUS_NOTICE_CLASS =
  "flex items-start gap-2 rounded-md border border-status-border bg-status px-4 py-3 text-label text-status-fg";

const ALERT_NOTICE_CLASS =
  "flex items-start gap-2 rounded-md border border-alert-border bg-alert px-4 py-3 text-label text-alert-fg";

export function SyncStatus() {
  const {
    online,
    syncing,
    pendingCount,
    rejectedCount,
    operations,
    sessionPausedMessage,
    syncMessage,
    discardRejected,
  } = useFinanceOffline();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const rejected = operations.filter(
    (operation) => operation.status === "rechazado",
  );

  const hasBanner =
    !online ||
    syncing ||
    pendingCount > 0 ||
    rejectedCount > 0 ||
    sessionPausedMessage !== null ||
    (syncMessage !== null && online);

  if (!hasBanner) {
    return null;
  }

  function handleDiscard(clientMutationId: string) {
    setConfirmingId(null);
    void discardRejected(clientMutationId);
  }

  return (
    <section
      aria-label="Estado de sincronización de Finanzas"
      className="mx-auto flex w-full max-w-md flex-col gap-2 px-5 pt-2"
    >
      {!online ? (
        <div role="status" aria-live="polite" className={STATUS_NOTICE_CLASS}>
          <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">
            Sin conexión. Puedes consultar las vistas abiertas y registrar
            cambios; se guardarán en este dispositivo como pendientes de
            sincronizar.
          </p>
        </div>
      ) : null}

      {pendingCount > 0 ? (
        <div role="status" aria-live="polite" className={STATUS_NOTICE_CLASS}>
          {syncing ? (
            <RefreshCw
              className="mt-0.5 size-4 shrink-0 animate-spin"
              aria-hidden="true"
            />
          ) : (
            <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          <p className="text-pretty">
            {syncing
              ? `Sincronizando ${pendingCount} ${pendingCount === 1 ? "cambio pendiente" : "cambios pendientes"}…`
              : `${pendingCount} ${pendingCount === 1 ? "cambio pendiente" : "cambios pendientes"} de sincronizar. Se enviarán en orden al volver internet.`}
          </p>
        </div>
      ) : null}

      {online && syncMessage ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-md border border-outline bg-surface-fog px-4 py-2 text-label text-pretty text-on-surface"
        >
          {syncMessage}
        </p>
      ) : null}

      {sessionPausedMessage ? (
        <div role="alert" className={ALERT_NOTICE_CLASS}>
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-pretty">
            {sessionPausedMessage} Tus cambios pendientes se conservan en este
            dispositivo.
          </p>
        </div>
      ) : null}

      {rejected.length > 0 ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-md border border-alert-border bg-alert p-4"
        >
          <div className="flex items-start gap-2 text-label text-alert-fg">
            <CircleAlert
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p className="text-pretty">
              {rejected.length === 1
                ? "1 cambio rechazado por el servidor. Se revirtió en la vista."
                : `${rejected.length} cambios rechazados por el servidor. Se revirtieron en la vista.`}
            </p>
          </div>
          <ul className="flex flex-col gap-2">
            {rejected.map((operation) => (
              <li
                key={operation.clientMutationId}
                className="flex flex-col gap-2 rounded-md border border-outline bg-surface p-3"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-body-md text-on-surface">
                    {OPERATION_LABELS[operation.operation]}
                  </span>
                  <span className="text-label text-pretty text-alert-fg">
                    Rechazado:{" "}
                    {operation.errorMessage ?? "El servidor rechazó el cambio."}
                  </span>
                </div>
                {confirmingId === operation.clientMutationId ? (
                  <div className="flex flex-col gap-2 rounded-md border border-alert-border bg-alert p-3">
                    <p className="text-label font-medium text-pretty text-alert-fg">
                      ¿Descartar este cambio?
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleDiscard(operation.clientMutationId)
                        }
                        className="inline-flex min-h-11 w-fit items-center justify-center gap-1.5 rounded-full bg-alert-emphasis px-4 text-label text-alert-emphasis-fg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <Trash2
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-label">Sí, descartar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingId(null)}
                        className="inline-flex min-h-11 w-fit items-center justify-center rounded-full border border-outline bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <span className="text-label">Cancelar</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmingId(operation.clientMutationId)
                    }
                    className="inline-flex min-h-11 w-fit items-center justify-center gap-1.5 rounded-full bg-alert-emphasis px-4 text-label text-alert-emphasis-fg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                    <span className="text-label">Descartar</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
