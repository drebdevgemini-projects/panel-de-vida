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
import { financeBudgetFormSchema } from "@/lib/finance/validators";

export async function saveBudgetAction(
  _prevState: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const resolved = resolveFinanceGuard(await requireFinanceAccess("editor"));
  if (!resolved.ok) {
    return resolved.state;
  }

  const parsed = financeBudgetFormSchema.safeParse({
    monthStart: formData.get("monthStart"),
    items: formData.get("items"),
  });
  if (!parsed.success) {
    return financeValidationErrorState(parsed.error.issues);
  }

  const mutation = readFinanceClientMutationId(formData);
  if (!mutation.ok) {
    return mutation.state;
  }

  const items = parsed.data.items.map((item) => ({
    category_id: item.categoryId,
    base_amount: item.baseAmount,
  }));

  try {
    const { error } = await resolved.guard.supabase.rpc(
      "finance_set_budget",
      {
        p_month: parsed.data.monthStart,
        p_items: items,
        p_client_mutation_id: mutation.value,
      },
    );
    if (error) {
      return financeRpcErrorState(error);
    }
    revalidateFinancePaths();
    return financeSuccessState("Presupuesto del mes guardado.", {
      clientMutationId: mutation.value ?? undefined,
    });
  } catch {
    return financeServerErrorState();
  }
}
