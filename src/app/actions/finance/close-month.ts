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
import { getBogotaTodayIso } from "@/lib/finance/dates";
import { requireFinanceAccess } from "@/lib/finance/finance-guard";
import { createFinanceCloseMonthSchema } from "@/lib/finance/validators";

export async function closeMonthAction(
  _prevState: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const resolved = resolveFinanceGuard(await requireFinanceAccess("admin"), {
    adminOnly: true,
  });
  if (!resolved.ok) {
    return resolved.state;
  }

  const parsed = createFinanceCloseMonthSchema(
    getBogotaTodayIso(),
  ).safeParse({
    monthStart: formData.get("monthStart"),
    closeDate: formData.get("closeDate"),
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
      "finance_close_month",
      {
        p_month: parsed.data.monthStart,
        p_close_date: parsed.data.closeDate,
        p_client_mutation_id: mutation.value,
      },
    );
    if (error || typeof data !== "string") {
      return financeRpcErrorState(error);
    }
    revalidateFinancePaths();
    return financeSuccessState(
      "Mes cerrado. El mes siguiente quedó abierto con los ajustes por exceso.",
      {
        nextMonth: data,
        clientMutationId: mutation.value ?? undefined,
      },
    );
  } catch {
    return financeServerErrorState();
  }
}
