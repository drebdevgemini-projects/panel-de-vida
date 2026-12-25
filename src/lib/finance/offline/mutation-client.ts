"use client";

import { archiveAccountAction } from "@/app/actions/finance/archive-account";
import { archiveCategoryAction } from "@/app/actions/finance/archive-category";
import { copyPreviousBudgetAction } from "@/app/actions/finance/copy-previous-budget";
import { createAccountAction } from "@/app/actions/finance/create-account";
import { createCategoryAction } from "@/app/actions/finance/create-category";
import { createDebtAction } from "@/app/actions/finance/create-debt";
import { createMovementAction } from "@/app/actions/finance/create-movement";
import { saveBudgetAction } from "@/app/actions/finance/save-budget";
import { updateAccountAction } from "@/app/actions/finance/update-account";
import { updateCategoryAction } from "@/app/actions/finance/update-category";
import { updateDebtAction } from "@/app/actions/finance/update-debt";
import { updateMovementAction } from "@/app/actions/finance/update-movement";
import { voidMovementAction } from "@/app/actions/finance/void-movement";
import {
  INITIAL_FINANCE_ACTION_STATE,
  MENSAJE_DATOS_INVALIDOS,
  MENSAJE_ERROR_FINANZAS,
  type FinanceActionState,
} from "@/lib/finance/errors";
import type {
  FinanceOfflineOperationName,
  FinanceOfflineRequest,
} from "@/lib/finance/offline-types";

import { enqueueFinanceOperation } from "./offline-store";

export const FINANCE_QUEUED_MESSAGE =
  "Guardado en este dispositivo. Queda pendiente de sincronizar cuando vuelva internet.";
export const FINANCE_QUEUE_FULL_MESSAGE =
  "Alcanzaste el límite de 200 cambios pendientes por sincronizar. Conéctate a internet para sincronizarlos antes de guardar más.";
export const FINANCE_QUEUE_UNAVAILABLE_MESSAGE =
  "No se pudo guardar el cambio en este dispositivo. Inténtalo de nuevo con conexión.";

function appendField(
  formData: FormData,
  key: string,
  value: string | number | null | undefined,
): void {
  if (value === null || value === undefined) {
    return;
  }
  if (typeof value === "number") {
    formData.append(key, Number.isNaN(value) ? "" : String(value));
    return;
  }
  formData.append(key, value);
}

function appendMovementFields(
  formData: FormData,
  payload: Extract<
    FinanceOfflineRequest,
    { operation: "create_movement" | "update_movement" }
  >["payload"],
): void {
  appendField(formData, "monthStart", payload.monthStart);
  appendField(formData, "kind", payload.kind);
  appendField(formData, "amount", payload.amount);
  appendField(formData, "occurredOn", payload.occurredOn);
  appendField(formData, "description", payload.description);
  appendField(formData, "accountId", payload.accountId);
  appendField(
    formData,
    "destinationAccountId",
    payload.destinationAccountId ?? "",
  );
  appendField(formData, "categoryId", payload.categoryId ?? "");
  appendField(formData, "debtId", payload.debtId ?? "");
  appendField(
    formData,
    "principalAmount",
    payload.principalAmount === null ? "" : payload.principalAmount,
  );
  appendField(
    formData,
    "interestAmount",
    payload.interestAmount === null ? "" : payload.interestAmount,
  );
  appendField(formData, "isAdjustment", payload.isAdjustment ? "true" : "false");
  appendField(formData, "sourceMonth", payload.sourceMonth ?? "");
}

export function buildFinanceFormData(
  request: FinanceOfflineRequest,
  clientMutationId: string,
): FormData {
  const formData = new FormData();
  formData.append("clientMutationId", clientMutationId);
  switch (request.operation) {
    case "create_category":
      appendField(formData, "id", request.payload.id);
      appendField(formData, "name", request.payload.name);
      break;
    case "update_category":
      appendField(formData, "categoryId", request.payload.categoryId);
      appendField(formData, "name", request.payload.name);
      break;
    case "archive_category":
      appendField(formData, "categoryId", request.payload.categoryId);
      break;
    case "set_budget":
      appendField(formData, "monthStart", request.payload.monthStart);
      appendField(formData, "items", JSON.stringify(request.payload.items));
      break;
    case "copy_previous_budget":
      appendField(formData, "monthStart", request.payload.monthStart);
      break;
    case "create_account":
      appendField(formData, "accountId", request.payload.id);
      appendField(formData, "name", request.payload.name);
      appendField(formData, "kind", request.payload.kind);
      appendField(formData, "initialBalance", request.payload.initialBalance);
      break;
    case "update_account":
      appendField(formData, "accountId", request.payload.accountId);
      appendField(formData, "name", request.payload.name);
      appendField(formData, "kind", request.payload.kind ?? "cuenta");
      appendField(formData, "initialBalance", request.payload.initialBalance);
      break;
    case "archive_account":
      appendField(formData, "accountId", request.payload.accountId);
      break;
    case "create_debt":
      appendField(formData, "debtId", request.payload.id);
      appendField(formData, "name", request.payload.name);
      appendField(formData, "initialAmount", request.payload.initialAmount);
      appendField(
        formData,
        "installmentAmount",
        request.payload.installmentAmount === null
          ? ""
          : request.payload.installmentAmount,
      );
      appendField(formData, "dueDate", request.payload.dueDate ?? "");
      appendField(formData, "notes", request.payload.notes ?? "");
      break;
    case "update_debt":
      appendField(formData, "debtId", request.payload.debtId);
      appendField(formData, "name", request.payload.name);
      appendField(formData, "initialAmount", request.payload.initialAmount);
      appendField(
        formData,
        "installmentAmount",
        request.payload.installmentAmount === null
          ? ""
          : request.payload.installmentAmount,
      );
      appendField(formData, "dueDate", request.payload.dueDate ?? "");
      appendField(formData, "notes", request.payload.notes ?? "");
      break;
    case "create_movement":
      appendField(formData, "movementId", request.payload.id);
      appendMovementFields(formData, request.payload);
      break;
    case "update_movement":
      appendField(formData, "movementId", request.payload.movementId);
      appendMovementFields(formData, request.payload);
      break;
    case "void_movement":
      appendField(formData, "movementId", request.payload.movementId);
      break;
  }
  return formData;
}

export type FinanceDispatchResult =
  | { kind: "state"; state: FinanceActionState }
  | { kind: "network" };

function isNetworkFailure(error: unknown): boolean {
  if (error instanceof TypeError) {
    return true;
  }
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return (
      message.includes("fetch") ||
      message.includes("network") ||
      message.includes("failed to fetch") ||
      message.includes("load failed")
    );
  }
  return true;
}

export async function callFinanceOperation(
  operation: FinanceOfflineOperationName,
  payload: FinanceOfflineRequest["payload"] | Record<string, unknown>,
  clientMutationId: string,
): Promise<FinanceDispatchResult> {
  const request = { operation, payload } as FinanceOfflineRequest;
  let formData: FormData;
  try {
    formData = buildFinanceFormData(request, clientMutationId);
  } catch {
    return {
      kind: "state",
      state: {
        status: "error",
        message: MENSAJE_DATOS_INVALIDOS,
        fieldErrors: {},
        code: "validation",
      },
    };
  }

  try {
    let state: FinanceActionState;
    switch (operation) {
      case "create_category":
        state = await createCategoryAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "update_category":
        state = await updateCategoryAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "archive_category":
        state = await archiveCategoryAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "set_budget":
        state = await saveBudgetAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "copy_previous_budget":
        state = await copyPreviousBudgetAction(
          INITIAL_FINANCE_ACTION_STATE,
          formData,
        );
        break;
      case "create_account":
        state = await createAccountAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "update_account":
        state = await updateAccountAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "archive_account":
        state = await archiveAccountAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "create_debt":
        state = await createDebtAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "update_debt":
        state = await updateDebtAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "create_movement":
        state = await createMovementAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "update_movement":
        state = await updateMovementAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
      case "void_movement":
        state = await voidMovementAction(INITIAL_FINANCE_ACTION_STATE, formData);
        break;
    }
    if (!state.clientMutationId) {
      state = { ...state, clientMutationId };
    }
    return { kind: "state", state };
  } catch (error) {
    if (isNetworkFailure(error)) {
      return { kind: "network" };
    }
    return {
      kind: "state",
      state: {
        status: "error",
        message: MENSAJE_ERROR_FINANZAS,
        fieldErrors: {},
        code: "server",
        clientMutationId,
      },
    };
  }
}

function notifyQueueChanged(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new Event("finance-offline-queue-changed"));
  if (typeof navigator === "undefined" || navigator.onLine !== false) {
    window.dispatchEvent(new Event("finance-offline-sync-request"));
  }
}

async function queueOperation(
  userId: string,
  request: FinanceOfflineRequest,
  clientMutationId: string,
): Promise<FinanceActionState> {
  const result = await enqueueFinanceOperation({
    userId,
    request,
    clientMutationId,
  });
  if (!result.ok) {
    if (result.reason === "full") {
      return {
        status: "error",
        message: FINANCE_QUEUE_FULL_MESSAGE,
        fieldErrors: {},
        code: "conflict",
        clientMutationId,
      };
    }
    if (result.reason === "invalid") {
      return {
        status: "error",
        message: MENSAJE_DATOS_INVALIDOS,
        fieldErrors: {},
        code: "validation",
        clientMutationId,
      };
    }
    return {
      status: "error",
      message: FINANCE_QUEUE_UNAVAILABLE_MESSAGE,
      fieldErrors: {},
      code: "server",
      clientMutationId,
    };
  }
  notifyQueueChanged();
  return {
    status: "queued",
    message: FINANCE_QUEUED_MESSAGE,
    fieldErrors: {},
    entityId:
      "id" in result.operation.payload
        ? String(result.operation.payload.id)
        : undefined,
    clientMutationId,
    queueOperation: request.operation,
  };
}

export async function submitFinanceOperation(input: {
  userId: string;
  operation: FinanceOfflineOperationName;
  payload: FinanceOfflineRequest["payload"] | Record<string, unknown>;
  clientMutationId?: string;
}): Promise<FinanceActionState> {
  const clientMutationId = input.clientMutationId ?? crypto.randomUUID();
  const request = {
    operation: input.operation,
    payload: input.payload,
  } as FinanceOfflineRequest;

  const offline =
    typeof navigator !== "undefined" && navigator.onLine === false;
  if (offline) {
    return queueOperation(input.userId, request, clientMutationId);
  }

  const result = await callFinanceOperation(
    input.operation,
    input.payload,
    clientMutationId,
  );
  if (result.kind === "network") {
    return queueOperation(input.userId, request, clientMutationId);
  }
  return result.state;
}

export function createClientMutationId(): string {
  return crypto.randomUUID();
}
