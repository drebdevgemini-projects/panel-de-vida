"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/admin/admin-guard";
import {
  mapStudyGuardFailure,
  mapStudyRpcError,
} from "@/lib/study/action-errors";
import { MENSAJE_ERROR_ESTUDIO } from "@/lib/study/errors";
import type { PlanWeekState } from "@/lib/study/state";
import { createAdminClient } from "@/lib/supabase/admin";
import { updatePlanWeekSchema } from "@/lib/study/validators";

export async function updatePlanWeekAction(
  _prevState: PlanWeekState,
  formData: FormData,
): Promise<PlanWeekState> {
  const guard = await requireAdmin();
  if (!guard.ok) {
    if (guard.reason === "unauthenticated") {
      redirect("/acceso");
    }
    const failure = mapStudyGuardFailure(guard.reason, { adminOnly: true });
    return {
      status: "error",
      message: failure.message,
      code: failure.code,
    };
  }

  const parsed = updatePlanWeekSchema.safeParse({
    planWeekId: formData.get("planWeekId"),
    category: formData.get("category"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "La semana no es válida.",
      code: "validation",
    };
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return {
      status: "error",
      message: MENSAJE_ERROR_ESTUDIO,
      code: "server",
    };
  }

  const { planWeekId, category } = parsed.data;

  try {
    const { data, error } = await admin.rpc("study_update_plan_week", {
      p_plan_week_id: planWeekId,
      p_category: category,
    });

    if (error) {
      const mapped = mapStudyRpcError(error);
      return {
        status: "error",
        message: mapped.message,
        code: mapped.code,
      };
    }

    const changed = Array.isArray(data)
      ? data.filter((item): item is string => typeof item === "string")
      : [];

    try {
      revalidatePath("/estudio");
    } catch {
      // La vista se refresca en la siguiente navegación.
    }

    return {
      status: "success",
      message:
        changed.length > 0
          ? "Categoría de la semana actualizada."
          : "La categoría de la semana no cambió.",
      updatedWeekIds: changed,
    };
  } catch {
    return {
      status: "error",
      message: MENSAJE_ERROR_ESTUDIO,
      code: "server",
    };
  }
}
