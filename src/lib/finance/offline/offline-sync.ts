"use client";

import { sortPendingForSync } from "@/lib/finance/offline-logic";

import { callFinanceOperation } from "./mutation-client";
import {
  listPendingFinanceOperations,
  markFinanceOperationRejected,
  removeFinanceOperation,
} from "./offline-store";

export interface FinanceSyncResult {
  status: "done" | "offline" | "network" | "paused" | "error";
  synced: number;
  rejected: number;
  message: string | null;
}

const inFlight = new Map<string, Promise<FinanceSyncResult>>();

const SYNC_ERROR_MESSAGE =
  "No se pudieron sincronizar los cambios. Se reintentará cuando vuelva la conexión.";

function isOffline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine === false;
}

async function runSync(userId: string): Promise<FinanceSyncResult> {
  if (isOffline()) {
    return { status: "offline", synced: 0, rejected: 0, message: null };
  }
  let synced = 0;
  let rejected = 0;

  for (let guard = 0; guard < 500; guard += 1) {
    if (isOffline()) {
      return { status: "offline", synced, rejected, message: null };
    }
    const operations = await listPendingFinanceOperations(userId);
    const queue = sortPendingForSync(operations);
    if (queue.length === 0) {
      return { status: "done", synced, rejected, message: null };
    }

    let progressed = false;
    for (const item of queue) {
      if (isOffline()) {
        return { status: "offline", synced, rejected, message: null };
      }
      const result = await callFinanceOperation(
        item.operation,
        item.payload,
        item.clientMutationId,
      );
      if (result.kind === "network") {
        return {
          status: "network",
          synced,
          rejected,
          message: SYNC_ERROR_MESSAGE,
        };
      }
      const state = result.state;
      if (state.status === "success" || state.status === "queued") {
        await removeFinanceOperation(item.clientMutationId);
        synced += 1;
        progressed = true;
        continue;
      }
      if (state.code === "unauthenticated" || state.code === "pending") {
        return {
          status: "paused",
          synced,
          rejected,
          message:
            state.message ??
            "Tu sesión expiró. Inicia sesión de nuevo para sincronizar.",
        };
      }
      if (state.code === "server" || !state.code) {
        return {
          status: "error",
          synced,
          rejected,
          message: SYNC_ERROR_MESSAGE,
        };
      }
      await markFinanceOperationRejected(
        item.clientMutationId,
        state.message ?? "El servidor rechazó este cambio.",
      );
      rejected += 1;
      progressed = true;
    }
    if (!progressed) {
      return {
        status: "error",
        synced,
        rejected,
        message: SYNC_ERROR_MESSAGE,
      };
    }
  }

  return {
    status: "error",
    synced,
    rejected,
    message: SYNC_ERROR_MESSAGE,
  };
}

/**
 * Sincronización single-flight por usuario: recorre la cola en orden FIFO y
 * nunca ejecuta dos envíos simultáneos de la misma cola.
 */
export function syncPendingFinanceOperations(
  userId: string,
): Promise<FinanceSyncResult> {
  const existing = inFlight.get(userId);
  if (existing) {
    return existing;
  }
  const promise = runSync(userId).finally(() => {
    inFlight.delete(userId);
  });
  inFlight.set(userId, promise);
  return promise;
}
