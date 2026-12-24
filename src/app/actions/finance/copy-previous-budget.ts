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
import { financeCopyBudgetSchema } from "@/lib/finance/validators";

export async function copyPreviousBudgetAction(
  _prevState: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const resolved = resolveFinanceGuard(await requireFinanceAccess("editor"));
  if (!resolved.ok) {
    return resolved.state;
  }

  const parsed = financeCopyBudgetSchema.safeParse({
    monthStart: formData.get("monthStart"),
  });
  if (!parsed.success) {
    return financeValidationErrorState(parsed.error.issues);
  }

  const mutation = readFinanceClientMutationId(formData);
  if (!mutation.ok) {
    return mutation.state;
  }

  try {
    const { error } = await resolved.guard.supabase.rpc(
      "finance_copy_previous_budget",
      {
        p_month: parsed.data.monthStart,
        p_client_mutation_id: mutation.value,
      },
    );
    if (error) {
      return financeRpcErrorState(error);
    }
    revalidateFinancePaths();
    return financeSuccessState("Presupuesto copiado del mes anterior.", {
      clientMutationId: mutation.value ?? undefined,
    });
  } catch {
    return financeServerErrorState();
  }
}
