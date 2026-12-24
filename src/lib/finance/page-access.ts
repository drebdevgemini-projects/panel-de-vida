import { redirect } from "next/navigation";

import { getPanelContext } from "@/lib/app/panel-context";
import type { VisibleModule } from "@/lib/auth/module-access";

export type FinancePageAccess = {
  profileId: string;
  displayName: string;
  isAdmin: boolean;
  canEdit: boolean;
  access: VisibleModule["access"];
};

/**
 * Verifica en el servidor el acceso al módulo Finanzas durante la
 * renderización de una ruta. Redirige a `/hoy?aviso=sin-permiso` si el módulo
 * no está visible y a la portada de Finanzas si falta el nivel requerido.
 */
export async function requireFinancePage(
  min: "lector" | "editor" | "admin",
): Promise<FinancePageAccess> {
  const { profile, modules } = await getPanelContext();
  const financeModule = modules.find((item) => item.key === "finanzas");

  if (!financeModule) {
    redirect("/hoy?aviso=sin-permiso");
  }

  const canEdit =
    profile.is_admin || financeModule.access === "editor";

  if (min === "admin" && !profile.is_admin) {
    redirect("/finanzas/cierre?aviso=solo-admin");
  }

  if (min === "editor" && !canEdit) {
    redirect("/finanzas?aviso=solo-editor");
  }

  return {
    profileId: profile.id,
    displayName: profile.display_name,
    isAdmin: profile.is_admin,
    canEdit,
    access: financeModule.access,
  };
}
