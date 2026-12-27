"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  mapScheduleGuardFailure,
  mapScheduleRpcError,
} from "@/lib/schedule/action-errors";
import { SCHEDULE_FALLBACK_ERROR } from "@/lib/schedule/errors";
import { requireScheduleAccess } from "@/lib/schedule/schedule-guard";
import type { ActivityFormState } from "@/lib/schedule/state";
import {
  getScheduleFieldErrors,
  scheduleActivityFormSchema,
  scheduleActivityIdSchema,
} from "@/lib/schedule/validators";

export async function updateScheduleActivityAction(
  _prevState: ActivityFormState,
  formData: FormData,
): Promise<ActivityFormState> {
  const guard = await requireScheduleAccess("editor");
  if (!guard.ok) {
    if (guard.reason === "unauthenticated") {
      redirect("/acceso");
    }
    const failure = mapScheduleGuardFailure(guard.reason);
    return {
      status: "error",
      message: failure.message,
      fieldErrors: {},
      code: failure.code,
    };
  }

  const parsedId = scheduleActivityIdSchema.safeParse(
    formData.get("activityId"),
  );
  if (!parsedId.success) {
    return {
      status: "error",
      message: parsedId.error.issues[0]?.message ?? "La actividad no es válida.",
      fieldErrors: {},
      code: "validation",
    };
  }

  const noDateFlag = formData.get("noDate");
  const isNoDate =
    noDateFlag === "true" || noDateFlag === "on" || noDateFlag === "1";

  const parsed = scheduleActivityFormSchema.safeParse({
    title: formData.get("title"),
    kind: formData.get("kind"),
    weekdays: formData.getAll("weekdays"),
    scheduledDate: isNoDate ? "" : formData.get("scheduledDate"),
    time: formData.get("time"),
    endTime: formData.get("endTime"),
    durationMinutes: formData.get("durationMinutes"),
    notes: formData.get("notes"),
    assigneeIds: formData.getAll("assigneeIds"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ?? "Revisa los datos de la actividad.",
      fieldErrors: getScheduleFieldErrors(parsed.error),
      code: "validation",
    };
  }

  const activityId = parsedId.data;
  const payload = parsed.data;

  try {
    const { data, error } = await guard.supabase.rpc(
      "schedule_update_activity",
      {
        p_activity_id: activityId,
        p_kind: payload.kind,
        p_title: payload.title,
        p_weekday_mask: payload.weekdayMask,
        p_scheduled_date: payload.scheduledDate,
        p_time: payload.time,
        p_duration_minutes: payload.durationMinutes,
        p_notes: payload.notes,
        p_assignee_ids: payload.assigneeIds,
      },
    );

    if (error || typeof data !== "string") {
      const mapped = error
        ? mapScheduleRpcError(error)
        : {
            message: SCHEDULE_FALLBACK_ERROR,
            code: "server" as const,
            fieldErrors: {},
          };
      return {
        status: "error",
        message: mapped.message,
        fieldErrors: mapped.fieldErrors,
        code: mapped.code,
      };
    }
  } catch {
    return {
      status: "error",
      message: SCHEDULE_FALLBACK_ERROR,
      fieldErrors: {},
      code: "server",
    };
  }

  try {
    revalidatePath("/horario");
    revalidatePath("/horario/pendientes");
    revalidatePath("/horario/mapa");
    revalidatePath(`/horario/${activityId}`);
    revalidatePath(`/horario/${activityId}/editar`);
    revalidatePath("/hoy");
  } catch {
    // La siguiente navegación obtendrá los datos frescos.
  }

  redirect(`/horario/${activityId}?aviso=guardada`);
}
