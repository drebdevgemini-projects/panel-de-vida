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
import { isValidUuid, moveOccurrenceSchema } from "@/lib/schedule/validators";

export async function moveOccurrenceAction(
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

  const parsed = moveOccurrenceSchema.safeParse({
    occurrenceId: formData.get("occurrenceId"),
    newDate: formData.get("newDate"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Elige una fecha válida.",
      code: "validation",
    };
  }

  const { occurrenceId, newDate } = parsed.data;
  const rawActivityId = formData.get("activityId");
  const activityId =
    typeof rawActivityId === "string" && isValidUuid(rawActivityId)
      ? rawActivityId
      : null;
  const shouldRedirectToDetail =
    Boolean(activityId) && formData.get("redirectToDetail") === "true";

  let updatedOccurrenceId: string;
  try {
    const { data, error } = await guard.supabase.rpc(
      "schedule_move_occurrence",
      {
        p_occurrence_id: occurrenceId,
        p_new_date: newDate,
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

    updatedOccurrenceId = data;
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
    revalidatePath("/horario/mapa");
    revalidatePath("/hoy");
    if (activityId) {
      revalidatePath(`/horario/${activityId}`);
    }
  } catch {
    // La siguiente navegación obtendrá los datos frescos.
  }

  if (shouldRedirectToDetail && activityId) {
    redirect(
      `/horario/${activityId}?fecha=${encodeURIComponent(newDate)}&aviso=reprogramada`,
    );
  }

  return {
    status: "success",
    message: `Ocurrencia reprogramada para el ${formatDateShort(newDate)}.`,
    occurrenceId: updatedOccurrenceId,
  };
}
