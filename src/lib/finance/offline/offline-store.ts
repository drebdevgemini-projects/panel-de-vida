"use client";

import {
  countPendingOperations,
  isOfflineQueueableOperation,
  isPendingFinanceOperation,
  isPendingQueueFull,
  MAX_PENDING_FINANCE_OPERATIONS,
  type FinanceOfflineRequest,
  type PendingFinanceOperation,
} from "@/lib/finance/offline-types";

const DB_NAME = "panel-familiar-finance-offline";
const DB_VERSION = 1;
const STORE_NAME = "pending_ops";
const USER_INDEX = "userId_sequence";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB no está disponible."));
  }
  if (dbPromise) {
    return dbPromise;
  }
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const store = db.objectStoreNames.contains(STORE_NAME)
        ? request.transaction?.objectStore(STORE_NAME)
        : db.createObjectStore(STORE_NAME, { keyPath: "clientMutationId" });
      if (store && !store.indexNames.contains(USER_INDEX)) {
        store.createIndex(USER_INDEX, ["userId", "sequence"], {
          unique: false,
        });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error("No se pudo abrir la cola offline."));
    };
  });
  return dbPromise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Error de IndexedDB."));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Error de IndexedDB."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Transacción cancelada."));
  });
}

function normalizeRecords(records: unknown[]): PendingFinanceOperation[] {
  return records
    .filter(isPendingFinanceOperation)
    .sort((a, b) => a.sequence - b.sequence);
}

function byUser(
  records: readonly PendingFinanceOperation[],
  userId: string,
): PendingFinanceOperation[] {
  return records.filter((record) => record.userId === userId);
}

export type EnqueueFinanceOperationResult =
  | { ok: true; operation: PendingFinanceOperation }
  | { ok: false; reason: "full" | "invalid" | "unavailable" };

export async function listPendingFinanceOperations(
  userId: string,
): Promise<PendingFinanceOperation[]> {
  try {
    const db = await openDatabase();
    const transaction = db.transaction(STORE_NAME, "readonly");
    const records = await requestResult(
      transaction.objectStore(STORE_NAME).getAll(),
    );
    await transactionDone(transaction);
    return byUser(normalizeRecords(records), userId);
  } catch {
    return [];
  }
}

export async function listAllPendingFinanceOperations(): Promise<
  PendingFinanceOperation[]
> {
  try {
    const db = await openDatabase();
    const transaction = db.transaction(STORE_NAME, "readonly");
    const records = await requestResult(
      transaction.objectStore(STORE_NAME).getAll(),
    );
    await transactionDone(transaction);
    return normalizeRecords(records);
  } catch {
    return [];
  }
}

export async function countPendingFinanceOperations(): Promise<number> {
  const records = await listAllPendingFinanceOperations();
  return countPendingOperations(records).pending;
}

export async function enqueueFinanceOperation(input: {
  userId: string;
  request: FinanceOfflineRequest;
  clientMutationId: string;
}): Promise<EnqueueFinanceOperationResult> {
  if (!isOfflineQueueableOperation(input.request.operation)) {
    return { ok: false, reason: "invalid" };
  }
  try {
    const db = await openDatabase();
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const records = normalizeRecords(await requestResult(store.getAll()));
    const userRecords = byUser(records, input.userId);
    const counts = countPendingOperations(userRecords);
    if (isPendingQueueFull(counts.pending)) {
      transaction.abort();
      return { ok: false, reason: "full" };
    }
    const maxSequence = userRecords.reduce(
      (max, record) => Math.max(max, record.sequence),
      0,
    );
    const operation: PendingFinanceOperation = {
      clientMutationId: input.clientMutationId,
      userId: input.userId,
      sequence: maxSequence + 1,
      createdAt: new Date().toISOString(),
      status: "pendiente",
      errorMessage: null,
      ...input.request,
    };
    if (!isPendingFinanceOperation(operation)) {
      transaction.abort();
      return { ok: false, reason: "invalid" };
    }
    store.put(operation);
    await transactionDone(transaction);
    return { ok: true, operation };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export async function markFinanceOperationRejected(
  clientMutationId: string,
  message: string,
): Promise<void> {
  try {
    const db = await openDatabase();
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const current = (await requestResult(
      store.get(clientMutationId),
    )) as PendingFinanceOperation | undefined;
    if (current && isPendingFinanceOperation(current)) {
      store.put({ ...current, status: "rechazado", errorMessage: message });
    }
    await transactionDone(transaction);
  } catch {
    // Si IndexedDB no está disponible, la cola no cambia.
  }
}

export async function removeFinanceOperation(
  clientMutationId: string,
): Promise<void> {
  try {
    const db = await openDatabase();
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(clientMutationId);
    await transactionDone(transaction);
  } catch {
    // Tolerante a errores de almacenamiento.
  }
}

export async function clearFinanceOperationsByUser(
  userId: string,
): Promise<void> {
  try {
    const db = await openDatabase();
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const records = normalizeRecords(await requestResult(store.getAll()));
    for (const record of byUser(records, userId)) {
      store.delete(record.clientMutationId);
    }
    await transactionDone(transaction);
  } catch {
    // Tolerante a errores de almacenamiento.
  }
}

export async function clearAllFinanceOperations(): Promise<void> {
  try {
    const db = await openDatabase();
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).clear();
    await transactionDone(transaction);
  } catch {
    // Tolerante a errores de almacenamiento.
  }
}

export { MAX_PENDING_FINANCE_OPERATIONS };
