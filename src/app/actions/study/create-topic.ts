"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  mapStudyGuardFailure,
  mapStudyRpcError,
  mapValidationFieldErrors,
} from "@/lib/study/action-errors";
import { MENSAJE_ERROR_ESTUDIO, MENSAJE_SIN_PERMISO_ESCRITURA } from "@/lib/study/errors";
import type { TopicFormState } from "@/lib/study/state";
import { requireStudyAccess } from "@/lib/study/study-guard";
import { createStudyTopicSchema } from "@/lib/study/validators";

export async function createTopicAction(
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

  const parsed = createStudyTopicSchema.safeParse({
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

  try {
    const { data, error } = await guard.supabase
      .from("study_topics")
      .insert({
        title: parsed.data.title,
        category: parsed.data.category,
        reference: parsed.data.reference,
        notes: parsed.data.notes,
        links: parsed.data.links,
      })
      .select("id")
      .single();

    if (error || !data?.id) {
      const mapped = error
        ? mapStudyRpcError(error, {
            message:
              error.code === "42501"
                ? MENSAJE_SIN_PERMISO_ESCRITURA
                : MENSAJE_ERROR_ESTUDIO,
            code: error.code === "42501" ? "forbidden" : "server",
          })
        : { message: MENSAJE_ERROR_ESTUDIO, code: "server" as const };
      return {
        status: "error",
        message: mapped.message,
        fieldErrors: {},
        code: mapped.code,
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

  try {
    revalidatePath("/estudio");
    revalidatePath("/estudio/temas/nuevo");
    revalidatePath("/hoy");
  } catch {
    // La siguiente navegación obtendrá los datos frescos.
  }

  redirect("/estudio?tab=biblioteca&aviso=tema-creado");
}
