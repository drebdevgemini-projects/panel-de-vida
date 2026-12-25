import { parseCopInput } from "./money.ts";
import type { FinanceAccountKind, FinanceMovementKind } from "./types.ts";

export interface AccountSubmitPayload {
  name: string;
  kind: FinanceAccountKind;
  initialBalance: number;
}

export interface MovementSubmitPayload {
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

export function buildAccountSubmitPayload(
  formData: FormData,
): AccountSubmitPayload {
  return {
    name: String(formData.get("name") ?? ""),
    kind: String(formData.get("kind") ?? "") as FinanceAccountKind,
    initialBalance:
      parseCopInput(String(formData.get("initialBalance") ?? "")) ?? -1,
  };
}

export function buildMovementSubmitPayload(
  formData: FormData,
  defaultMonthStart: string,
): MovementSubmitPayload {
  const submittedKind = String(
    formData.get("kind") ?? "",
  ) as FinanceMovementKind;
  const submittedIsPago = submittedKind === "pago_deuda";
  const submittedIsGasto = submittedKind === "gasto";
  const parsedAmount = parseCopInput(String(formData.get("amount") ?? ""));
  const rawPrincipal = String(formData.get("principalAmount") ?? "").trim();
  const rawInterest = String(formData.get("interestAmount") ?? "").trim();
  const principalAmount = submittedIsPago
    ? rawPrincipal === ""
      ? -1
      : (parseCopInput(rawPrincipal) ?? -1)
    : null;
  const interestAmount = submittedIsPago
    ? rawInterest === ""
      ? 0
      : (parseCopInput(rawInterest) ?? -1)
    : null;
  const rawDestination = String(formData.get("destinationAccountId") ?? "");
  const rawCategory = String(formData.get("categoryId") ?? "");
  const rawDebt = String(formData.get("debtId") ?? "");
  const rawSourceMonth = String(formData.get("sourceMonth") ?? "");
  const adjustmentRequested =
    String(formData.get("isAdjustment") ?? "") === "true";

  return {
    monthStart: String(formData.get("monthStart") ?? defaultMonthStart),
    kind: submittedKind,
    amount: parsedAmount ?? -1,
    occurredOn: String(formData.get("occurredOn") ?? ""),
    description: String(formData.get("description") ?? ""),
    accountId: String(formData.get("accountId") ?? ""),
    destinationAccountId:
      submittedKind === "transferencia" && rawDestination
        ? rawDestination
        : null,
    categoryId:
      (submittedIsGasto ||
        (submittedIsPago &&
          interestAmount !== null &&
          interestAmount > 0)) &&
      rawCategory
        ? rawCategory
        : null,
    debtId: submittedIsPago && rawDebt ? rawDebt : null,
    principalAmount,
    interestAmount,
    isAdjustment: submittedIsGasto && adjustmentRequested,
    sourceMonth:
      submittedIsGasto && adjustmentRequested && rawSourceMonth
        ? rawSourceMonth
        : null,
  };
}
