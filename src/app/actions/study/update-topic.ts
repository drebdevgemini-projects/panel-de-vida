"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  mapStudyGuardFailure,
  mapStudyRpcError,
  mapValidationFieldErrors,
} from "@/lib/study/action-errors";
import {
  MENSAJE_ERROR_ESTUDIO,
  MENSAJE_SIN_PERMISO_ESCRITURA,
  MENSAJE_TEMA_ARCHIVADO,
  MENSAJE_TEMA_CATEGORIA_PROGRAMADA,
  MENSAJE_TEMA_NO_ENCONTRADO,
} from "@/lib/study/errors";
import type { TopicFormState } from "@/lib/study/state";
import { requireStudyAccess } from "@/lib/study/study-guard";
import { updateStudyTopicSchema } from "@/lib/study/validators";

export async function updateTopicAction(
  _prevState: TopicFormState,
  formData: FormData,
): Promise<TopicFormState> {
  const guard = await requireStudyAccess("editor");
  if (!guard.ok) {
    if (guard.reason === "unauthenticated") {
      redirect("/acceso");
    }
    const failure = mapStudyGuardFailure(guard.reason, { adminOnly: false });
    return {
      status: "error",
      message: failure.message,
      fieldErrors: {},
      code: failure.code,
    };
  }

  const parsed = updateStudyTopicSchema.safeParse({
    topicId: formData.get("topicId"),
    title: formData.get("title"),
    category: formData.get("category"),
    reference: formData.get("reference"),
    notes: formData.get("notes"),
    links: formData.get("links"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Revisa los datos del tema.",
      fieldErrors: mapValidationFieldErrors(parsed.error.issues),
      code: "validation",
    };
  }

  const { topicId } = parsed.data;

  try {
    const { data: current, error: currentError } = await guard.supabase
      .from("study_topics")
      .select("id, category, archived_at")
      .eq("id", topicId)
      .maybeSingle();

    if (currentError) {
      return {
        status: "error",
        message: MENSAJE_ERROR_ESTUDIO,
        fieldErrors: {},
        code: "server",
      };
    }
    if (!current) {
      return {
        status: "error",
        message: MENSAJE_TEMA_NO_ENCONTRADO,
        fieldErrors: {},
        code: "not_found",
      };
    }

    const currentRow = current as {
      id: string;
      category: string;
      archived_at: string | null;
    };

    if (currentRow.archived_at) {
      return {
        status: "error",
        message: MENSAJE_TEMA_ARCHIVADO,
        fieldErrors: {},
        code: "conflict",
      };
    }

    if (currentRow.category !== parsed.data.category) {
      const { data: scheduled, error: scheduledError } = await guard.supabase
        .from("study_sessions")
        .select("id")
        .eq("topic_id", topicId)
        .limit(1)
        .maybeSingle();

      if (scheduledError) {
        return {
          status: "error",
          message: MENSAJE_ERROR_ESTUDIO,
          fieldErrors: {},
          code: "server",
        };
      }
      if (scheduled) {
        return {
          status: "error",
          message: MENSAJE_TEMA_CATEGORIA_PROGRAMADA,
          fieldErrors: { category: MENSAJE_TEMA_CATEGORIA_PROGRAMADA },
          code: "conflict",
        };
      }
    }

    const { data: updated, error: updateError } = await guard.supabase
      .from("study_topics")
      .update({
        title: parsed.data.title,
        category: parsed.data.category,
        reference: parsed.data.reference,
        notes: parsed.data.notes,
        links: parsed.data.links,
      })
      .eq("id", topicId)
      .is("archived_at", null)
      .select("id")
      .maybeSingle();

    if (updateError) {
      const mapped = mapStudyRpcError(updateError, {
        message:
          updateError.code === "42501"
            ? MENSAJE_SIN_PERMISO_ESCRITURA
            : MENSAJE_ERROR_ESTUDIO,
        code: updateError.code === "42501" ? "forbidden" : "server",
      });
      return {
        status: "error",
        message: mapped.message,
        fieldErrors: {},
        code: mapped.code,
      };
    }
    if (!updated) {
      return {
        status: "error",
        message: MENSAJE_TEMA_ARCHIVADO,
        fieldErrors: {},
        code: "conflict",
      };
    }
  } catch {
    return {
      status: "error",
      message: MENSAJE_ERROR_ESTUDIO,
      fieldErrors: {},
      code: "server",
    };
  }

  revalidatePath("/estudio");
  revalidatePath(`/estudio/temas/${topicId}`);
  revalidatePath("/horario");
  revalidatePath("/horario/pendientes");
  revalidatePath("/hoy");

  return {
    status: "success",
    message: "Cambios guardados en el tema.",
    fieldErrors: {},
    topicId,
  };
}
