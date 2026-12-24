"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  mapScheduleGuardFailure,
  mapScheduleRpcError,
} from "@/lib/schedule/action-errors";
import { SCHEDULE_FALLBACK_ERROR } from "@/lib/schedule/errors";
import { requireScheduleAccess } from "@/lib/schedule/schedule-guard";
import type { OccurrenceActionState } from "@/lib/schedule/state";
import {
  isValidUuid,
  setOccurrenceCompletedSchema,
} from "@/lib/schedule/validators";

/**
 * Marca o desmarca una ocurrencia como hecha (RF-36).
 * Accesible desde nivel `lector`: la RPC `schedule_set_occurrence_completed`
 * valida en la base de datos si el usuario es responsable (solo para marcar)
 * o editor/administrador, además de la ventana de 7 días.
 */
export async function setOccurrenceCompletedAction(
  _prevState: OccurrenceActionState,
  formData: FormData,
): Promise<OccurrenceActionState> {
  const guard = await requireScheduleAccess("lector");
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

  const parsed = setOccurrenceCompletedSchema.safeParse({
    occurrenceId: formData.get("occurrenceId"),
    completed: formData.get("completed"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "La ocurrencia no es válida.",
      code: "validation",
    };
  }

  const { occurrenceId, completed } = parsed.data;
  const rawActivityId = formData.get("activityId");
  const activityId =
    typeof rawActivityId === "string" && isValidUuid(rawActivityId)
      ? rawActivityId
      : null;

  try {
    const { data, error } = await guard.supabase.rpc(
      "schedule_set_occurrence_completed",
      {
        p_occurrence_id: occurrenceId,
        p_completed: completed,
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

    return {
      status: "success",
      message: completed
        ? "Actividad marcada como hecha."
        : "Marca de cumplimiento retirada.",
      occurrenceId: data,
    };
  } catch {
    return {
      status: "error",
      message: SCHEDULE_FALLBACK_ERROR,
      code: "server",
    };
  }
}
