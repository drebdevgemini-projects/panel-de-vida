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
import { financeVoidMovementSchema } from "@/lib/finance/validators";

export async function voidMovementAction(
  _prevState: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const resolved = resolveFinanceGuard(await requireFinanceAccess("editor"));
  if (!resolved.ok) {
    return resolved.state;
  }

  const parsed = financeVoidMovementSchema.safeParse({
    movementId: formData.get("movementId"),
  });
  if (!parsed.success) {
    return financeValidationErrorState(parsed.error.issues);
  }

  const mutation = readFinanceClientMutationId(formData);
  if (!mutation.ok) {
    return mutation.state;
  }

  const movementId = parsed.data.movementId;
  try {
    const { data, error } = await resolved.guard.supabase.rpc(
      "finance_void_movement",
      {
        p_movement_id: movementId,
        p_client_mutation_id: mutation.value,
      },
    );
    if (error || typeof data !== "string") {
      return financeRpcErrorState(error);
    }
    revalidateFinancePaths([`/finanzas/movimientos/${movementId}/editar`]);
    return financeSuccessState(
      "Movimiento anulado. Se conserva en el historial y deja de contar en los cálculos.",
      {
        entityId: data,
        clientMutationId: mutation.value ?? undefined,
      },
    );
  } catch {
    return financeServerErrorState();
  }
}
