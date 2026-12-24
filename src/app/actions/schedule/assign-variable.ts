"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  mapScheduleGuardFailure,
  mapScheduleRpcError,
} from "@/lib/schedule/action-errors";
import { formatDateShort } from "@/lib/schedule/dates";
import { SCHEDULE_FALLBACK_ERROR } from "@/lib/schedule/errors";
import { requireScheduleAccess } from "@/lib/schedule/schedule-guard";
import type { OccurrenceActionState } from "@/lib/schedule/state";
import { assignVariableSchema } from "@/lib/schedule/validators";

export async function assignVariableAction(
  _prevState: OccurrenceActionState,
  formData: FormData,
): Promise<OccurrenceActionState> {
  const guard = await requireScheduleAccess("editor");
  if (!guard.ok) {
    if (guard.reason === "unauthenticated") {
      redirect("/acceso");
    }
    const failure = mapScheduleGuardFailure(guard.reason);
    return {
      status: "error",
      message: failure.message,
      code: failure.code,
    };
  }

  const parsed = assignVariableSchema.safeParse({
    activityId: formData.get("activityId"),
    date: formData.get("date"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Elige una fecha válida.",
      code: "validation",
    };
  }

  const { activityId, date } = parsed.data;
  const shouldRedirectToDetail = formData.get("redirectToDetail") === "true";

  let createdOccurrenceId: string;
  try {
    const { data, error } = await guard.supabase.rpc(
      "schedule_assign_variable",
      {
        p_activity_id: activityId,
        p_date: date,
      },
    );

    if (error || typeof data !== "string") {
      const mapped = error
        ? mapScheduleRpcError(error)
        : { message: SCHEDULE_FALLBACK_ERROR, code: "server" as const };
      return {
        status: "error",
        message: mapped.message,
        code: mapped.code,
      };
    }

    createdOccurrenceId = data;
  } catch {
    return {
      status: "error",
      message: SCHEDULE_FALLBACK_ERROR,
      code: "server",
    };
  }

  try {
    revalidatePath("/horario");
    revalidatePath("/horario/pendientes");
    revalidatePath(`/horario/${activityId}`);
    revalidatePath("/hoy");
  } catch {
    // La siguiente navegación obtendrá los datos frescos.
  }

  if (shouldRedirectToDetail) {
    redirect(
      `/horario/${activityId}?fecha=${encodeURIComponent(date)}&aviso=reprogramada`,
    );
  }

  return {
    status: "success",
    message: `Fecha asignada para el ${formatDateShort(date)}.`,
    occurrenceId: createdOccurrenceId,
  };
}
