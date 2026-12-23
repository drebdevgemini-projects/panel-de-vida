"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  mapGuardFailure,
  MENSAJE_ERROR_ADMIN,
} from "@/lib/admin/admin-errors";
import { requireAdmin } from "@/lib/admin/admin-guard";
import {
  canModifyManagedUser,
  getTargetRuleMessage,
} from "@/lib/admin/admin-rules";
import type { UpdatePermissionState } from "@/lib/admin/admin-state";
import { createAdminClient } from "@/lib/supabase/admin";
import { updatePermissionSchema } from "@/lib/validators/auth";

function errorState(
  message: string,
  code: UpdatePermissionState["code"] = "server",
): UpdatePermissionState {
  return { status: "error", message, fieldErrors: {}, code };
}

/**
 * Actualiza el nivel de permiso de un usuario no-administrador en un módulo
 * (RF-6). La fila del administrador es fija.
 */
export async function updatePermissionAction(
  _prevState: UpdatePermissionState,
  formData: FormData,
): Promise<UpdatePermissionState> {
  const guard = await requireAdmin();
  if (!guard.ok) {
    if (guard.reason === "unauthenticated") {
      redirect("/acceso");
    }
    const failure = mapGuardFailure(guard.reason);
    return errorState(failure.message, failure.code);
  }

  const parsed = updatePermissionSchema.safeParse({
    userId: formData.get("userId"),
    module: formData.get("module"),
    level: formData.get("level"),
  });

  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? "Los datos del permiso no son válidos.";
    return errorState(message, "validation");
  }

  const { userId, module, level } = parsed.data;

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

  try {
    const { error } = await admin
      .from("user_module_permissions")
      .upsert({ user_id: userId, module, level }, { onConflict: "user_id,module" });

    if (error) {
      return errorState(MENSAJE_ERROR_ADMIN);
    }
  } catch {
    return errorState(MENSAJE_ERROR_ADMIN);
  }

  try {
    revalidatePath("/hoy");
    revalidatePath("/admin/usuarios");
  } catch {
    // La interfaz refresca sus datos en la siguiente navegación.
  }

  return {
    status: "success",
    message: "Permiso actualizado.",
    fieldErrors: {},
    updated: { userId, module, level },
  };
}
