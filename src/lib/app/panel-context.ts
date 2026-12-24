import { cache } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";

import {
  getVisibleModules,
  type ModulePermissionRow,
  type VisibleModule,
} from "@/lib/auth/module-access";
import { createClient } from "@/lib/supabase/server";

export type PanelProfile = {
  id: string;
  display_name: string;
  email: string;
  is_admin: boolean;
  is_active: boolean;
  must_change_password: boolean;
};

export type PanelContext = {
  profile: PanelProfile;
  modules: VisibleModule[];
};

type ProfileRow = {
  id: string;
  display_name: string;
  email: string;
  is_admin: boolean;
  is_active: boolean;
  must_change_password: boolean;
};

async function loadPanelContext(): Promise<PanelContext> {
  // La sesión SSR y Supabase Auth leen la hora actual; sin `io()` el
  // prerender parcial puede intentar hornear ese valor en build.
  await io();
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (claimsError || typeof userId !== "string" || userId.length === 0) {
    redirect("/acceso");
  }

  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select(
      "id, display_name, email, is_admin, is_active, must_change_password",
    )
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    throw new Error("No se pudo cargar el perfil.");
  }

  const profile = profileData as ProfileRow | null;

  if (!profile) {
    redirect("/acceso");
  }

  if (!profile.is_active) {
    redirect("/acceso?estado=desactivado");
  }

  if (profile.must_change_password) {
    redirect("/cambiar-clave");
  }

  let permissions: ModulePermissionRow[] = [];

  if (!profile.is_admin) {
    const { data: permissionData, error: permissionError } = await supabase
      .from("user_module_permissions")
      .select("module, level")
      .eq("user_id", userId);

    if (permissionError) {
      throw new Error("No se pudieron cargar los permisos.");
    }

    permissions = (permissionData ?? []) as ModulePermissionRow[];
  }

  return {
    profile: {
      id: profile.id,
      display_name: profile.display_name,
      email: profile.email,
      is_admin: profile.is_admin,
      is_active: profile.is_active,
      must_change_password: profile.must_change_password,
    },
    modules: getVisibleModules({
      isAdmin: profile.is_admin,
      permissions,
    }),
  };
}

/** Contexto del usuario autenticado, memoizado por petición. */
export const getPanelContext = cache(loadPanelContext);
