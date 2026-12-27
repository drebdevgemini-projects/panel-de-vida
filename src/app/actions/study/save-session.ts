"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/admin/admin-guard";
import { mapStudyGuardFailure, mapValidationFieldErrors } from "@/lib/study/action-errors";
import { STUDY_SECTIONS } from "@/lib/study/catalog";
import {
  MENSAJE_ERROR_ESTUDIO,
  MENSAJE_RESPONSABLE_INVALIDO,
  MENSAJE_SIN_SECCIONES,
} from "@/lib/study/errors";
import { mapSessionFieldError } from "@/lib/study/session-errors";
import type { SessionFormState } from "@/lib/study/state";
import { createAdminClient } from "@/lib/supabase/admin";
import { studySessionInputSchema } from "@/lib/study/validators";

type SectionInsertRow = {
  section_type: string;
  position: number;
  body: string;
  links: unknown;
  responsible_user_id: string | null;
  responsible_name: string | null;
};

export async function saveSessionAction(
  _prevState: SessionFormState,
  formData: FormData,
): Promise<SessionFormState> {
  const guard = await requireAdmin();
  if (!guard.ok) {
    if (guard.reason === "unauthenticated") {
      redirect("/acceso");
    }
    const failure = mapStudyGuardFailure(guard.reason, { adminOnly: true });
    return {
      status: "error",
      message: failure.message,
      fieldErrors: {},
      code: failure.code,
    };
  }

  let sectionsRaw: unknown = null;
  try {
    const raw = formData.get("sectionsJson");
    sectionsRaw = typeof raw === "string" && raw.length > 0 ? JSON.parse(raw) : null;
  } catch {
    sectionsRaw = null;
  }

  const parsed = studySessionInputSchema.safeParse({
    sessionId: formData.get("sessionId") ?? "",
    planWeekId: formData.get("planWeekId"),
    topicId: formData.get("topicId"),
    scheduledDate: formData.get("scheduledDate"),
    scheduledTime: formData.get("scheduledTime") ?? "",
    scheduledEndTime: formData.get("scheduledEndTime") ?? "",
    sections: sectionsRaw,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ?? "Revisa los datos de la sesión.",
      fieldErrors: mapValidationFieldErrors(parsed.error.issues),
      code: "validation",
    };
  }

  const input = parsed.data;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return {
      status: "error",
      message: MENSAJE_ERROR_ESTUDIO,
      fieldErrors: {},
      code: "server",
    };
  }

  const peopleNames = new Map<string, string>();
  try {
    const { data, error } = await admin
      .from("profiles")
      .select("id, display_name")
      .eq("is_active", true);

    if (error) {
      return {
        status: "error",
        message: MENSAJE_ERROR_ESTUDIO,
        fieldErrors: {},
        code: "server",
      };
    }

    for (const row of (data ?? []) as Array<{
      id: string;
      display_name: string;
    }>) {
      peopleNames.set(row.id, row.display_name);
    }
  } catch {
    return {
      status: "error",
      message: MENSAJE_ERROR_ESTUDIO,
      fieldErrors: {},
      code: "server",
    };
  }

  const rows: SectionInsertRow[] = [];

  for (const definition of STUDY_SECTIONS) {
    const section = input.sections[definition.type];
    const body = section.body.trim();
    if (body.length === 0 && section.links.length === 0) {
      continue;
    }

    let responsibleId: string | null = section.responsibleId;
    let responsibleName: string | null = null;

    if (responsibleId) {
      const name = peopleNames.get(responsibleId);
      if (!name) {
        return {
          status: "error",
          message: MENSAJE_RESPONSABLE_INVALIDO,
          fieldErrors: { sections: MENSAJE_RESPONSABLE_INVALIDO },
          code: "validation",
        };
      }
      responsibleName = name;
    } else {
      responsibleId = null;
    }

    rows.push({
      section_type: definition.type,
      position: definition.position,
      body,
      links: section.links,
      responsible_user_id: responsibleId,
      responsible_name: responsibleName,
    });
  }

  if (rows.length === 0) {
    return {
      status: "error",
      message: MENSAJE_SIN_SECCIONES,
      fieldErrors: { sections: MENSAJE_SIN_SECCIONES },
      code: "validation",
    };
  }

  let sessionId: string;
  try {
    const { data, error } = await admin.rpc("study_save_session", {
      p_session_id: input.sessionId,
      p_plan_week_id: input.planWeekId,
      p_topic_id: input.topicId,
      p_scheduled_date: input.scheduledDate,
      p_scheduled_time: input.scheduledTime,
      p_scheduled_end_time: input.scheduledEndTime,
      p_sections: rows,
      p_created_by: guard.userId,
    });

    if (error || typeof data !== "string") {
      const mapped = error
        ? mapSessionFieldError(error)
        : { fieldErrors: {}, code: "server" as const, message: MENSAJE_ERROR_ESTUDIO };
      return {
        status: "error",
        message: mapped.message,
        fieldErrors: mapped.fieldErrors,
        code: mapped.code,
      };
    }
    sessionId = data;
  } catch {
    return {
      status: "error",
      message: MENSAJE_ERROR_ESTUDIO,
      fieldErrors: {},
      code: "server",
    };
  }

  try {
    revalidatePath("/estudio");
    revalidatePath("/estudio/sesion/nueva");
    revalidatePath(`/estudio/sesion/${sessionId}`);
    revalidatePath("/horario");
    revalidatePath("/horario/pendientes");
    revalidatePath("/hoy");
  } catch {
    // La vista se refresca en la siguiente navegación.
  }

  redirect(`/estudio/sesion/${sessionId}`);
}
