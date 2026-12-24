import { redirect } from "next/navigation";

import { getPanelContext } from "@/lib/app/panel-context";
import type { VisibleModule } from "@/lib/auth/module-access";

export type SchedulePageAccess = {
  profileId: string;
  displayName: string;
  isAdmin: boolean;
  canEditSchedule: boolean;
  access: VisibleModule["access"];
};

/**
 * Verifica en servidor el acceso al módulo Horario semanal durante la
 * renderización de una ruta. Redirige a `/hoy?aviso=sin-permiso` si el
 * usuario tiene `Sin acceso` y a `/horario?aviso=solo-editor` si se
 * requiere `Editor`/`Administrador` y solo tiene `Lector`.
 */
export async function requireSchedulePage(
  min: "lector" | "editor",
): Promise<SchedulePageAccess> {
  const { profile, modules } = await getPanelContext();
  const scheduleModule = modules.find((item) => item.key === "horario");

  if (!scheduleModule) {
    redirect("/hoy?aviso=sin-permiso");
  }

  const canEditSchedule =
    profile.is_admin || scheduleModule.access === "editor";

  if (min === "editor" && !canEditSchedule) {
    redirect("/horario?aviso=solo-editor");
  }

  return {
    profileId: profile.id,
    displayName: profile.display_name,
    isAdmin: profile.is_admin,
    canEditSchedule,
    access: scheduleModule.access,
  };
}
