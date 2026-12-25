"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

import type { FinanceActionState } from "@/lib/finance/errors";
import { submitFinanceOperation } from "@/lib/finance/offline/mutation-client";
import {
  countPendingOperations,
  type FinanceOfflineOperationName,
  type PendingFinanceOperation,
} from "@/lib/finance/offline-types";
import { syncPendingFinanceOperations } from "@/lib/finance/offline/offline-sync";
import {
  listPendingFinanceOperations,
  removeFinanceOperation,
} from "@/lib/finance/offline/offline-store";

export interface FinanceOfflineContextValue {
  userId: string;
  operations: readonly PendingFinanceOperation[];
  pendingCount: number;
  rejectedCount: number;
  online: boolean;
  syncing: boolean;
  sessionPausedMessage: string | null;
  syncMessage: string | null;
  submit: (
    operation: FinanceOfflineOperationName,
    payload: Record<string, unknown>,
  ) => Promise<FinanceActionState>;
  refreshQueue: () => Promise<void>;
  discardRejected: (clientMutationId: string) => Promise<void>;
}

const FinanceOfflineContext = createContext<FinanceOfflineContextValue | null>(
  null,
);

export function useFinanceOffline(): FinanceOfflineContextValue {
  const context = useContext(FinanceOfflineContext);
  if (!context) {
    throw new Error(
      "useFinanceOffline debe usarse dentro de FinanceOfflineProvider.",
    );
  }
  return context;
}

function subscribeOnline(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine !== false;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

export function FinanceOfflineProvider({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const online = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );
  const [operations, setOperations] = useState<PendingFinanceOperation[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [sessionPausedMessage, setSessionPausedMessage] = useState<string | null>(
    null,
  );
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const syncingRef = useRef(false);

  const refreshQueue = useCallback(async () => {
    const list = await listPendingFinanceOperations(userId);
    setOperations(list);
  }, [userId]);

  const runSync = useCallback(async () => {
    if (syncingRef.current) {
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return;
    }
    syncingRef.current = true;
    setSyncing(true);
    try {
      const result = await syncPendingFinanceOperations(userId);
      if (result.status === "paused") {
        setSessionPausedMessage(result.message);
      } else {
        setSessionPausedMessage(null);
      }
      if (result.synced > 0 || result.rejected > 0) {
        setSyncMessage(
          result.rejected > 0
            ? `${result.synced} cambios sincronizados · ${result.rejected} rechazados. Revisa el detalle abajo.`
            : `${result.synced} ${result.synced === 1 ? "cambio sincronizado" : "cambios sincronizados"}.`,
        );
      } else if (result.status === "done") {
        setSyncMessage(null);
      } else if (result.status === "network" || result.status === "error") {
        setSyncMessage(result.message);
      }
      await refreshQueue();
      if (
        result.synced > 0 &&
        typeof navigator !== "undefined" &&
        navigator.onLine !== false
      ) {
        router.refresh();
      }
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [refreshQueue, router, userId]);

  useEffect(() => {
    let active = true;
    const initialOnline =
      typeof navigator === "undefined" ? true : navigator.onLine !== false;

    const timer = window.setTimeout(() => {
      void refreshQueue().then(() => {
        if (active && initialOnline) {
          void runSync();
        }
      });
    }, 0);

    const handleQueueChanged = () => {
      void refreshQueue();
    };
    const handleSyncRequest = () => {
      void runSync();
    };
    const handleOnline = () => {
      setSessionPausedMessage(null);
      void refreshQueue().then(() => runSync());
    };
    const handleOffline = () => {
      // El estado `online` lo observa useSyncExternalStore.
    };
    const handleVisibility = () => {
      if (
        (typeof document === "undefined" || document.visibilityState === "visible") &&
        (typeof navigator === "undefined" || navigator.onLine !== false)
      ) {
        void refreshQueue().then(() => runSync());
      }
    };

    window.addEventListener("finance-offline-queue-changed", handleQueueChanged);
    window.addEventListener("finance-offline-sync-request", handleSyncRequest);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("focus", handleVisibility);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener(
        "finance-offline-queue-changed",
        handleQueueChanged,
      );
      window.removeEventListener(
        "finance-offline-sync-request",
        handleSyncRequest,
      );
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("focus", handleVisibility);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshQueue, runSync]);

  const submit = useCallback(
    async (
      operation: FinanceOfflineOperationName,
      payload: Record<string, unknown>,
    ): Promise<FinanceActionState> => {
      const result = await submitFinanceOperation({
        userId,
        operation,
        payload,
      });
      if (result.status === "queued") {
        await refreshQueue();
      }
      return result;
    },
    [refreshQueue, userId],
  );

  const discardRejected = useCallback(
    async (clientMutationId: string) => {
      await removeFinanceOperation(clientMutationId);
      await refreshQueue();
      if (typeof navigator === "undefined" || navigator.onLine !== false) {
        router.refresh();
      }
    },
    [refreshQueue, router],
  );

  const { pending, rejected } = countPendingOperations(operations);
  const value = useMemo<FinanceOfflineContextValue>(
    () => ({
      userId,
      operations,
      pendingCount: pending,
      rejectedCount: rejected,
      online,
      syncing,
      sessionPausedMessage,
      syncMessage,
      submit,
      refreshQueue,
      discardRejected,
    }),
    [
      userId,
      operations,
      pending,
      rejected,
      online,
      syncing,
      sessionPausedMessage,
      syncMessage,
      submit,
      refreshQueue,
      discardRejected,
    ],
  );

  return (
    <FinanceOfflineContext.Provider value={value}>
      {children}
    </FinanceOfflineContext.Provider>
  );
}
