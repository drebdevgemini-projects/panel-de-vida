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
import { financeAccountFormSchema } from "@/lib/finance/validators";

export async function createAccountAction(
  _prevState: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const resolved = resolveFinanceGuard(await requireFinanceAccess("editor"));
  if (!resolved.ok) {
    return resolved.state;
  }

  const parsed = financeAccountFormSchema.safeParse({
    accountId: formData.get("accountId") ?? formData.get("id"),
    name: formData.get("name"),
    kind: formData.get("kind"),
    initialBalance: formData.get("initialBalance"),
  });
  if (!parsed.success) {
    return financeValidationErrorState(parsed.error.issues);
  }

  const mutation = readFinanceClientMutationId(formData);
  if (!mutation.ok) {
    return mutation.state;
  }

  try {
    const { data, error } = await resolved.guard.supabase.rpc(
      "finance_create_account",
      {
        p_name: parsed.data.name,
        p_kind: parsed.data.kind,
        p_initial_balance: parsed.data.initialBalance,
        p_id: parsed.data.accountId,
        p_client_mutation_id: mutation.value,
      },
    );
    if (error || typeof data !== "string") {
      return financeRpcErrorState(error);
    }
    revalidateFinancePaths();
    return financeSuccessState("Cuenta o ahorro guardado.", {
      entityId: data,
      clientMutationId: mutation.value ?? undefined,
    });
  } catch {
    return financeServerErrorState();
  }
}
