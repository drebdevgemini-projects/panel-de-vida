"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  mapGuardFailure,
  mapResetPasswordError,
  MENSAJE_ERROR_ADMIN,
} from "@/lib/admin/admin-errors";
import { requireAdmin } from "@/lib/admin/admin-guard";
import {
  canModifyManagedUser,
  getTargetRuleMessage,
} from "@/lib/admin/admin-rules";
import type { ResetPasswordState } from "@/lib/admin/admin-state";
import { createAdminClient } from "@/lib/supabase/admin";
import { resetPasswordSchema } from "@/lib/validators/auth";

function errorState(
  message: string | null,
  code: ResetPasswordState["code"] = "server",
): ResetPasswordState {
  return { status: "error", message, fieldErrors: {}, code };
}

/**
 * Asigna una contraseña temporal nueva a un usuario no-administrador y
 * vuelve a marcar el cambio obligatorio (RF-8).
 */
export async function resetPasswordAction(
  _prevState: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const guard = await requireAdmin();
  if (!guard.ok) {
    if (guard.reason === "unauthenticated") {
      redirect("/acceso");
    }
    const failure = mapGuardFailure(guard.reason);
    return errorState(failure.message, failure.code);
  }

  const parsed = resetPasswordSchema.safeParse({
    userId: formData.get("userId"),
    temporaryPassword: formData.get("temporaryPassword"),
  });

  if (!parsed.success) {
    const message =
      parsed.error.issues.find((issue) => issue.path[0] === "temporaryPassword")
        ?.message ??
      parsed.error.issues[0]?.message ??
      "Los datos de la contraseña no son válidos.";
    return errorState(message, "validation");
  }

  const { userId, temporaryPassword } = parsed.data;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return errorState(MENSAJE_ERROR_ADMIN);
  }

  let target: { id: string; is_admin: boolean } | null = null;
  try {
    const { data, error } = await admin
      .from("profiles")
      .select("id, is_admin")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      return errorState(MENSAJE_ERROR_ADMIN);
    }
    target = (data as { id: string; is_admin: boolean } | null) ?? null;
  } catch {
    return errorState(MENSAJE_ERROR_ADMIN);
  }

  const rule = canModifyManagedUser(target);
  if (!rule.ok) {
    const code = rule.reason === "not_found" ? "not_found" : "forbidden";
    return errorState(getTargetRuleMessage(rule.reason), code);
  }

  // Primero se marca el cambio obligatorio: si Auth falla, la cuenta queda
  // en estado seguro (pendiente) y la acción se puede reintentar.
  try {
    const { data, error } = await admin
      .from("profiles")
      .update({ must_change_password: true })
      .eq("id", userId)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return errorState(MENSAJE_ERROR_ADMIN);
    }
  } catch {
    return errorState(MENSAJE_ERROR_ADMIN);
  }

  let updateError: unknown = null;
  try {
    const { error } = await admin.auth.admin.updateUserById(userId, {
      password: temporaryPassword,
    });
    updateError = error;
  } catch (error) {
    updateError = error;
  }

  if (updateError) {
    const mapped = mapResetPasswordError(updateError);
    return {
      status: "error",
      message: mapped.message,
      fieldErrors: mapped.fieldErrors,
      code: mapped.code,
    };
  }

  try {
    revalidatePath("/admin/usuarios");
  } catch {
    // La interfaz refresca sus datos en la siguiente navegación.
  }

  return {
    status: "success",
    message:
      "Contraseña temporal actualizada. El usuario deberá cambiarla en su próximo ingreso.",
    fieldErrors: {},
    userId,
  };
}
