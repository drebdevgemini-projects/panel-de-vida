/**
 * Construcción pura de la matriz usuario × módulo para `/admin/usuarios`.
 * Sin dependencias de Next/Supabase para probarla con `node --test`.
 */

import {
  APP_MODULES,
  type AppModule,
  type ModuleLevel,
} from "../auth/module-access.ts";

export type AdminProfileRow = {
  id: string;
  email: string;
  display_name: string;
  is_admin: boolean;
  is_active: boolean;
  must_change_password: boolean;
};

export type AdminPermissionRow = {
  user_id: string;
  module: string;
  level: string;
};

export type AdminMatrixUser = {
  id: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  isActive: boolean;
  mustChangePassword: boolean;
  levels: Record<AppModule, ModuleLevel>;
};

function normalizeLevel(value: string): ModuleLevel {
  if (value === "lector" || value === "editor") {
    return value;
  }
  return "sin_acceso";
}

function emptyLevels(): Record<AppModule, ModuleLevel> {
  return { horario: "sin_acceso", finanzas: "sin_acceso", estudio: "sin_acceso" };
}

/**
 * Ordena al administrador primero y luego por nombre visible.
 * Cualquier permiso faltante o desconocido equivale a `sin_acceso`.
 */
export function buildAdminMatrix(
  profiles: readonly AdminProfileRow[],
  permissions: readonly AdminPermissionRow[],
): AdminMatrixUser[] {
  const levelsByUser = new Map<string, Record<AppModule, ModuleLevel>>();
  for (const profile of profiles) {
    levelsByUser.set(profile.id, emptyLevels());
  }

  for (const permission of permissions) {
    const levels = levelsByUser.get(permission.user_id);
    if (!levels) {
      continue;
    }
    const moduleKey = permission.module as AppModule;
    if (!APP_MODULES.includes(moduleKey)) {
      continue;
    }
    levels[moduleKey] = normalizeLevel(permission.level);
  }

  return profiles
    .map<AdminMatrixUser>((profile) => ({
      id: profile.id,
      email: profile.email,
      displayName: profile.display_name,
      isAdmin: profile.is_admin,
      isActive: profile.is_active,
      mustChangePassword: profile.must_change_password,
      levels: levelsByUser.get(profile.id) ?? emptyLevels(),
    }))
    .sort((a, b) => {
      if (a.isAdmin !== b.isAdmin) {
        return a.isAdmin ? -1 : 1;
      }
      return a.displayName.localeCompare(b.displayName, "es-CO", {
        sensitivity: "base",
      });
    });
}

export function getInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return "?";
  }
  return Array.from(trimmed)[0].toLocaleUpperCase("es-CO");
}
