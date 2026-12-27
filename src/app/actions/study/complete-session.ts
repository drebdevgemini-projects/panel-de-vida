"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/admin/admin-guard";
import {
  mapStudyGuardFailure,
  mapStudyRpcError,
} from "@/lib/study/action-errors";
import { MENSAJE_ERROR_ESTUDIO } from "@/lib/study/errors";
import type { CompleteSessionState } from "@/lib/study/state";
import { createAdminClient } from "@/lib/supabase/admin";
import { completeStudySessionSchema } from "@/lib/study/validators";

export async function completeSessionAction(
  _prevState: CompleteSessionState,
  formData: FormData,
): Promise<CompleteSessionState> {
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

  const parsed = completeStudySessionSchema.safeParse({
    sessionId: formData.get("sessionId"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "La sesión no es válida.",
      code: "validation",
    };
  }

  const { sessionId } = parsed.data;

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

  let topicId: string | null = null;
  try {
    const { data, error } = await admin.rpc("study_complete_session", {
      p_session_id: sessionId,
      p_completed_by: guard.userId,
    });

    if (error || typeof data !== "string") {
      const mapped = error
        ? mapStudyRpcError(error)
        : { message: MENSAJE_ERROR_ESTUDIO, code: "server" as const };
      return {
        status: "error",
        message: mapped.message,
        code: mapped.code,
      };
    }
    topicId = data;
  } catch {
    return {
      status: "error",
      message: MENSAJE_ERROR_ESTUDIO,
      code: "server",
    };
  }

  try {
    revalidatePath("/estudio");
    revalidatePath(`/estudio/sesion/${sessionId}`);
    if (topicId) {
      revalidatePath(`/estudio/temas/${topicId}`);
    }
    revalidatePath("/horario");
    revalidatePath("/horario/pendientes");
    revalidatePath("/hoy");
  } catch {
    // La vista se refresca en la siguiente navegación.
  }

  return {
    status: "success",
    message:
      "Sesión marcada como abordada. El tema quedó archivado en la biblioteca.",
    topicId: topicId ?? undefined,
  };
}
