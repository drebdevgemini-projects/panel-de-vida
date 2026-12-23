/**
 * Catálogo de módulos y filtrado por permisos (RF-11).
 * Sin dependencias de Next/Supabase para probarlo con `node --test`.
 */

export const APP_MODULES = ["horario", "finanzas", "estudio"] as const;

export type AppModule = (typeof APP_MODULES)[number];
export type ModuleLevel = "sin_acceso" | "lector" | "editor";
export type ModuleAccess = "lector" | "editor" | "admin";

export type ModuleDefinition = {
  key: AppModule;
  label: string;
  shortLabel: string;
  description: string;
};

export const MODULE_CATALOG: Record<AppModule, ModuleDefinition> = {
  horario: {
    key: "horario",
    label: "Horario semanal",
    shortLabel: "Horario",
    description: "Actividades de la familia, de lunes a domingo.",
  },
  finanzas: {
    key: "finanzas",
    label: "Finanzas",
    shortLabel: "Finanzas",
    description: "Presupuesto del hogar, ahorros y deudas en pesos.",
  },
  estudio: {
    key: "estudio",
    label: "Estudio bíblico",
    shortLabel: "Estudio",
    description: "Programa semestral y temas por sesión.",
  },
};

const MODULE_KEYS = new Set<string>(APP_MODULES);

export type ModulePermissionRow = {
  module: string;
  level: string;
};

export type VisibleModule = ModuleDefinition & {
  access: ModuleAccess;
};

function isAppModule(value: string): value is AppModule {
  return MODULE_KEYS.has(value);
}

function isAccessLevel(value: string): value is "lector" | "editor" {
  return value === "lector" || value === "editor";
}

/**
 * Devuelve los módulos que debe ver el usuario en Hoy y en la navegación.
 * - Admin: los tres módulos (rol global, igual que `has_module_access`).
 * - Resto: solo filas con nivel `lector` o `editor`; `sin_acceso` no aparece.
 */
export function getVisibleModules({
  isAdmin,
  permissions,
}: {
  isAdmin: boolean;
  permissions: readonly ModulePermissionRow[];
}): VisibleModule[] {
  if (isAdmin) {
    return APP_MODULES.map((key) => ({
      ...MODULE_CATALOG[key],
      access: "admin",
    }));
  }

  const levels = new Map<AppModule, "lector" | "editor">();
  for (const row of permissions) {
    if (isAppModule(row.module) && isAccessLevel(row.level)) {
      levels.set(row.module, row.level);
    }
  }

  const visible: VisibleModule[] = [];
  for (const key of APP_MODULES) {
    const level = levels.get(key);
    if (level) {
      visible.push({ ...MODULE_CATALOG[key], access: level });
    }
  }
  return visible;
}

export function getAccessLabel(access: ModuleAccess): string {
  if (access === "admin") {
    return "Administrador";
  }
  return access === "lector" ? "Lector" : "Editor";
}
