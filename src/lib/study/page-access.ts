import { redirect } from "next/navigation";

import { getPanelContext } from "@/lib/app/panel-context";
import type { VisibleModule } from "@/lib/auth/module-access";

export type StudyPageAccess = {
  profileId: string;
  displayName: string;
  isAdmin: boolean;
  canEditTopics: boolean;
  access: VisibleModule["access"];
};

/**
 * Verifica en el servidor el acceso al módulo Estudio bíblico durante la
 * renderización de una página. Lleva a Hoy si el módulo no está permitido y a
 * la portada de Estudio si falta el nivel requerido.
 */
export async function requireStudyPage(
  min: "lector" | "editor" | "admin",
): Promise<StudyPageAccess> {
  const { profile, modules } = await getPanelContext();
  const studyModule = modules.find((item) => item.key === "estudio");

  if (!studyModule) {
    redirect("/hoy?aviso=sin-permiso");
  }

  if (min === "admin" && !profile.is_admin) {
    redirect("/estudio?aviso=solo-admin");
  }

  if (min === "editor" && studyModule.access === "lector") {
    redirect("/estudio?aviso=solo-editor");
  }

  return {
    profileId: profile.id,
    displayName: profile.display_name,
    isAdmin: profile.is_admin,
    canEditTopics: profile.is_admin || studyModule.access === "editor",
    access: studyModule.access,
  };
}
