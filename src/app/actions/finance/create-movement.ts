"use server";

import type { FinanceActionState } from "@/lib/finance/errors";
import {
  financeRpcErrorState,
  financeServerErrorState,
  financeSuccessState,
  financeValidationErrorState,
  readFinanceClientMutationId,
  revalidateFinancePaths,
  resolveFinanceGuard,
} from "@/lib/finance/action-utils";
import { requireFinanceAccess } from "@/lib/finance/finance-guard";
import { financeMovementFormSchema } from "@/lib/finance/validators";

export async function createMovementAction(
  _prevState: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const resolved = resolveFinanceGuard(await requireFinanceAccess("editor"));
  if (!resolved.ok) {
    return resolved.state;
  }

  const parsed = financeMovementFormSchema.safeParse({
    movementId: formData.get("movementId") ?? formData.get("id"),
    monthStart: formData.get("monthStart"),
    kind: formData.get("kind"),
    amount: formData.get("amount"),
    occurredOn: formData.get("occurredOn"),
    description: formData.get("description"),
    accountId: formData.get("accountId"),
    destinationAccountId: formData.get("destinationAccountId"),
    categoryId: formData.get("categoryId"),
    debtId: formData.get("debtId"),
    principalAmount: formData.get("principalAmount"),
    interestAmount: formData.get("interestAmount"),
    isAdjustment: formData.get("isAdjustment"),
    sourceMonth: formData.get("sourceMonth"),
  });
  if (!parsed.success) {
    return financeValidationErrorState(parsed.error.issues);
  }

  const mutation = readFinanceClientMutationId(formData);
  if (!mutation.ok) {
    return mutation.state;
  }

  const payload = parsed.data;
  try {
    const { data, error } = await resolved.guard.supabase.rpc(
      "finance_create_movement",
      {
        p_month: payload.monthStart,
        p_kind: payload.kind,
        p_amount: payload.amount,
        p_occurred_on: payload.occurredOn,
        p_description: payload.description,
        p_account_id: payload.accountId,
        p_destination_account_id: payload.destinationAccountId,
        p_category_id: payload.categoryId,
        p_debt_id: payload.debtId,
        p_principal_amount: payload.principalAmount,
        p_interest_amount: payload.interestAmount,
        p_is_adjustment: payload.isAdjustment,
        p_source_month: payload.sourceMonth,
        p_id: payload.movementId,
        p_client_mutation_id: mutation.value,
      },
    );
    if (error || typeof data !== "string") {
      return financeRpcErrorState(error);
    }
    revalidateFinancePaths();
    return financeSuccessState("Movimiento registrado.", {
      entityId: data,
      clientMutationId: mutation.value ?? undefined,
    });
  } catch {
    return financeServerErrorState();
  }
}
