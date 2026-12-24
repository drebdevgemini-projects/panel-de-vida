"use server";

import type { FinanceActionState } from "@/lib/finance/errors";
import {
  financeRpcErrorState,
  financeServerErrorState,
  financeSuccessState,
  financeValidationErrorState,
  readFinanceClientMutationId,
  readOptionalUuidField,
  revalidateFinancePaths,
  resolveFinanceGuard,
} from "@/lib/finance/action-utils";
import { requireFinanceAccess } from "@/lib/finance/finance-guard";
import { financeCategoryCreateSchema } from "@/lib/finance/validators";

export async function createCategoryAction(
  _prevState: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const resolved = resolveFinanceGuard(await requireFinanceAccess("editor"));
  if (!resolved.ok) {
    return resolved.state;
  }

  const parsed = financeCategoryCreateSchema.safeParse({
    name: formData.get("name"),
  });
  if (!parsed.success) {
    return financeValidationErrorState(parsed.error.issues);
  }

  const mutation = readFinanceClientMutationId(formData);
  if (!mutation.ok) {
    return mutation.state;
  }
  const id = readOptionalUuidField(formData, "id");
  if (!id.ok) {
    return id.state;
  }

  try {
    const { data, error } = await resolved.guard.supabase.rpc(
      "finance_create_category",
      {
        p_name: parsed.data.name,
        p_id: id.value,
        p_client_mutation_id: mutation.value,
      },
    );
    if (error || typeof data !== "string") {
      return financeRpcErrorState(error);
    }
    revalidateFinancePaths();
    return financeSuccessState("Categoría creada.", {
      entityId: data,
      clientMutationId: mutation.value ?? undefined,
    });
  } catch {
    return financeServerErrorState();
  }
}
