import type {
  FinanceAccountKind,
  FinanceMovementKind,
} from "./types.ts";

export const MAX_PENDING_FINANCE_OPERATIONS = 200;

export interface FinanceMovementPayload {
  monthStart: string;
  kind: FinanceMovementKind;
  amount: number;
  occurredOn: string;
  description: string;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  debtId: string | null;
  principalAmount: number | null;
  interestAmount: number | null;
  isAdjustment: boolean;
  sourceMonth: string | null;
}

export type FinanceOfflineRequest =
  | {
      operation: "create_category";
      payload: { id: string; name: string };
    }
  | {
      operation: "update_category";
      payload: { categoryId: string; name: string };
    }
  | {
      operation: "archive_category";
      payload: { categoryId: string };
    }
  | {
      operation: "set_budget";
      payload: {
        monthStart: string;
        items: Array<{ categoryId: string; baseAmount: number }>;
      };
    }
  | {
      operation: "copy_previous_budget";
      payload: { monthStart: string };
    }
  | {
      operation: "create_account";
      payload: {
        id: string;
        name: string;
        kind: FinanceAccountKind;
        initialBalance: number;
      };
    }
  | {
      operation: "update_account";
      payload: {
        accountId: string;
        name: string;
        initialBalance: number;
        kind?: FinanceAccountKind;
      };
    }
  | {
      operation: "archive_account";
      payload: { accountId: string };
    }
  | {
      operation: "create_debt";
      payload: {
        id: string;
        name: string;
        initialAmount: number;
        installmentAmount: number | null;
        dueDate: string | null;
        notes: string | null;
      };
    }
  | {
      operation: "update_debt";
      payload: {
        debtId: string;
        name: string;
        initialAmount: number;
        installmentAmount: number | null;
        dueDate: string | null;
        notes: string | null;
      };
    }
  | {
      operation: "create_movement";
      payload: FinanceMovementPayload & { id: string };
    }
  | {
      operation: "update_movement";
      payload: FinanceMovementPayload & { movementId: string };
    }
  | {
      operation: "void_movement";
      payload: { movementId: string };
    };

export type FinanceOfflineOperationName = FinanceOfflineRequest["operation"];

export const FINANCE_OFFLINE_OPERATION_NAMES = [
  "create_category",
  "update_category",
  "archive_category",
  "set_budget",
  "copy_previous_budget",
  "create_account",
  "update_account",
  "archive_account",
  "create_debt",
  "update_debt",
  "create_movement",
  "update_movement",
  "void_movement",
] as const satisfies readonly FinanceOfflineOperationName[];

export type FinancePendingStatus = "pendiente" | "rechazado";

export type PendingFinanceOperation = FinanceOfflineRequest & {
  clientMutationId: string;
  userId: string;
  sequence: number;
  createdAt: string;
  status: FinancePendingStatus;
  errorMessage: string | null;
};

export function isOfflineQueueableOperation(
  operation: string,
): operation is FinanceOfflineOperationName {
  return (FINANCE_OFFLINE_OPERATION_NAMES as readonly string[]).includes(
    operation,
  );
}

export function isPendingQueueFull(count: number): boolean {
  return count >= MAX_PENDING_FINANCE_OPERATIONS;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasString(payload: Record<string, unknown>, key: string): boolean {
  return typeof payload[key] === "string" && payload[key].length > 0;
}

function isFinanceMovementPayload(payload: Record<string, unknown>): boolean {
  return (
    hasString(payload, "monthStart") &&
    hasString(payload, "kind") &&
    hasString(payload, "occurredOn") &&
    hasString(payload, "description") &&
    hasString(payload, "accountId") &&
    typeof payload.amount === "number"
  );
}

function isValidRequest(value: Record<string, unknown>): boolean {
  if (typeof value.operation !== "string" || !isRecord(value.payload)) {
    return false;
  }
  const payload = value.payload;
  switch (value.operation) {
    case "create_category":
      return (
        hasString(payload, "id") &&
        UUID_PATTERN.test(String(payload.id)) &&
        hasString(payload, "name")
      );
    case "update_category":
      return hasString(payload, "categoryId") && hasString(payload, "name");
    case "archive_category":
      return hasString(payload, "categoryId");
    case "set_budget":
      return (
        hasString(payload, "monthStart") && Array.isArray(payload.items)
      );
    case "copy_previous_budget":
      return hasString(payload, "monthStart");
    case "create_account":
      return (
        hasString(payload, "id") &&
        UUID_PATTERN.test(String(payload.id)) &&
        hasString(payload, "name") &&
        hasString(payload, "kind")
      );
    case "update_account":
      return hasString(payload, "accountId") && hasString(payload, "name");
    case "archive_account":
      return hasString(payload, "accountId");
    case "create_debt":
      return (
        hasString(payload, "id") &&
        UUID_PATTERN.test(String(payload.id)) &&
        hasString(payload, "name") &&
        typeof payload.initialAmount === "number"
      );
    case "update_debt":
      return (
        hasString(payload, "debtId") &&
        hasString(payload, "name") &&
        typeof payload.initialAmount === "number"
      );
    case "create_movement":
      return (
        hasString(payload, "id") &&
        UUID_PATTERN.test(String(payload.id)) &&
        isFinanceMovementPayload(payload)
      );
    case "update_movement":
      return (
        hasString(payload, "movementId") && isFinanceMovementPayload(payload)
      );
    case "void_movement":
      return hasString(payload, "movementId");
    default:
      return false;
  }
}

/** Valida el sobre serializable guardado en IndexedDB. */
export function isPendingFinanceOperation(
  value: unknown,
): value is PendingFinanceOperation {
  if (!isRecord(value)) {
    return false;
  }
  if (
    typeof value.clientMutationId !== "string" ||
    !UUID_PATTERN.test(value.clientMutationId) ||
    typeof value.userId !== "string" ||
    !UUID_PATTERN.test(value.userId) ||
    typeof value.sequence !== "number" ||
    !Number.isSafeInteger(value.sequence) ||
    value.sequence < 0 ||
    typeof value.createdAt !== "string" ||
    (value.status !== "pendiente" && value.status !== "rechazado") ||
    !(value.errorMessage === null || typeof value.errorMessage === "string")
  ) {
    return false;
  }
  return isValidRequest(value);
}

export function countPendingOperations(
  pending: readonly PendingFinanceOperation[],
): { pending: number; rejected: number } {
  let pendientes = 0;
  let rechazados = 0;
  for (const item of pending) {
    if (item.status === "pendiente") {
      pendientes += 1;
    } else {
      rechazados += 1;
    }
  }
  return { pending: pendientes, rejected: rechazados };
}
