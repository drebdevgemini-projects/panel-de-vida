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
import { financeDebtFormSchema } from "@/lib/finance/validators";

export async function createDebtAction(
  _prevState: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const resolved = resolveFinanceGuard(await requireFinanceAccess("editor"));
  if (!resolved.ok) {
    return resolved.state;
  }

  const parsed = financeDebtFormSchema.safeParse({
    debtId: formData.get("debtId") ?? formData.get("id"),
    name: formData.get("name"),
    initialAmount: formData.get("initialAmount"),
    installmentAmount: formData.get("installmentAmount"),
    dueDate: formData.get("dueDate"),
    notes: formData.get("notes"),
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
      "finance_create_debt",
      {
        p_name: parsed.data.name,
        p_initial_amount: parsed.data.initialAmount,
        p_installment_amount: parsed.data.installmentAmount,
        p_due_date: parsed.data.dueDate,
        p_notes: parsed.data.notes,
        p_id: parsed.data.debtId,
        p_client_mutation_id: mutation.value,
      },
    );
    if (error || typeof data !== "string") {
      return financeRpcErrorState(error);
    }
    revalidateFinancePaths();
    return financeSuccessState("Deuda guardada.", {
      entityId: data,
      clientMutationId: mutation.value ?? undefined,
    });
  } catch {
    return financeServerErrorState();
  }
}
