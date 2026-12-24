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
import { archiveActivitySchema } from "@/lib/schedule/validators";

export async function archiveScheduleActivityAction(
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

  const parsed = archiveActivitySchema.safeParse({
    activityId: formData.get("activityId"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "La actividad no es válida.",
      code: "validation",
    };
  }

  const { activityId } = parsed.data;

  try {
    const { data, error } = await guard.supabase.rpc(
      "schedule_archive_activity",
      {
        p_activity_id: activityId,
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
    revalidatePath(`/horario/${activityId}`);
    revalidatePath("/hoy");
  } catch {
    // La siguiente navegación obtendrá los datos frescos.
  }

  redirect("/horario?aviso=archivada");
}
