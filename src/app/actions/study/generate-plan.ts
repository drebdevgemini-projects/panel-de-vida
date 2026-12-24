"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/admin/admin-guard";
import {
  mapStudyGuardFailure,
  mapStudyRpcError,
} from "@/lib/study/action-errors";
import { isStudyCategory } from "@/lib/study/catalog";
import { getMondaysInMonth } from "@/lib/study/dates";
import { MENSAJE_ERROR_ESTUDIO } from "@/lib/study/errors";
import { proposeMonthPlan, type LastSeenByCategory } from "@/lib/study/plan";
import type { PlanActionState } from "@/lib/study/state";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateStudyPlanSchema } from "@/lib/study/validators";

const MENSAJE_PLAN_GENERADO = "Propuesta del mes generada.";
const MENSAJE_PLAN_REGENERADO = "Propuesta del mes regenerada.";

export async function generateStudyPlanAction(
  _prevState: PlanActionState,
  formData: FormData,
): Promise<PlanActionState> {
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

  const parsed = generateStudyPlanSchema.safeParse({
    monthStart: formData.get("monthStart"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "El mes no es válido.",
      code: "validation",
    };
  }

  const { monthStart } = parsed.data;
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

  let existingPlanId: string | null = null;
  const lastSeen: LastSeenByCategory = {};

  try {
    const [planResult, completedResult] = await Promise.all([
      admin
        .from("study_month_plans")
        .select("id")
        .eq("month_start", monthStart)
        .maybeSingle(),
      admin
        .from("study_sessions")
        .select("scheduled_date, study_plan_weeks (category)")
        .not("completed_at", "is", null)
        .lt("scheduled_date", monthStart),
    ]);

    if (planResult.error || completedResult.error) {
      return {
        status: "error",
        message: MENSAJE_ERROR_ESTUDIO,
        code: "server",
      };
    }

    existingPlanId = (planResult.data as { id: string } | null)?.id ?? null;

    type CompletedRow = {
      scheduled_date: string;
      study_plan_weeks:
        | { category: string }
        | Array<{ category: string }>
        | null;
    };

    for (const row of (completedResult.data ?? []) as CompletedRow[]) {
      const relation = Array.isArray(row.study_plan_weeks)
        ? row.study_plan_weeks[0]
        : row.study_plan_weeks;
      if (!relation || !isStudyCategory(relation.category)) {
        continue;
      }
      const current = lastSeen[relation.category];
      if (!current || row.scheduled_date > current) {
        lastSeen[relation.category] = row.scheduled_date;
      }
    }
  } catch {
    return {
      status: "error",
      message: MENSAJE_ERROR_ESTUDIO,
      code: "server",
    };
  }

  const proposal = proposeMonthPlan(getMondaysInMonth(monthStart), lastSeen);

  try {
    const { error } = await admin.rpc("study_replace_month_plan", {
      p_month_start: monthStart,
      p_created_by: guard.userId,
      p_weeks: proposal,
    });

    if (error) {
      const mapped = mapStudyRpcError(error);
      return {
        status: "error",
        message: mapped.message,
        code: mapped.code,
      };
    }
  } catch {
    return {
      status: "error",
      message: MENSAJE_ERROR_ESTUDIO,
      code: "server",
    };
  }

  try {
    revalidatePath("/estudio");
  } catch {
    // La vista se refresca en la siguiente navegación.
  }

  return {
    status: "success",
    message: existingPlanId
      ? MENSAJE_PLAN_REGENERADO
      : MENSAJE_PLAN_GENERADO,
  };
}
