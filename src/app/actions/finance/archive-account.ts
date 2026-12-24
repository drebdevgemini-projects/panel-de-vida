"use server";

import type { FinanceActionState } from "@/lib/finance/errors";
import {
  financeRpcErrorState,
  financeServerErrorState,
  financeSuccessState,
  readFinanceClientMutationId,
  readRequiredUuidField,
  revalidateFinancePaths,
  resolveFinanceGuard,
} from "@/lib/finance/action-utils";
import { requireFinanceAccess } from "@/lib/finance/finance-guard";

export async function archiveAccountAction(
  _prevState: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const resolved = resolveFinanceGuard(await requireFinanceAccess("editor"));
  if (!resolved.ok) {
    return resolved.state;
  }

  const accountId = readRequiredUuidField(
    formData,
    "accountId",
    "La cuenta no es válida.",
  );
  if (!accountId.ok) {
    return accountId.state;
  }
  const mutation = readFinanceClientMutationId(formData);
  if (!mutation.ok) {
    return mutation.state;
  }

  try {
    const { data, error } = await resolved.guard.supabase.rpc(
      "finance_archive_account",
      {
        p_account_id: accountId.value,
        p_client_mutation_id: mutation.value,
      },
    );
    if (error || typeof data !== "string") {
      return financeRpcErrorState(error);
    }
    revalidateFinancePaths();
    return financeSuccessState("Cuenta archivada. Su historial y saldo se conservan.", {
      entityId: data,
      clientMutationId: mutation.value ?? undefined,
    });
  } catch {
    return financeServerErrorState();
  }
}
