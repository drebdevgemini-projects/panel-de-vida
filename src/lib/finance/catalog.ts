/**
 * Catálogo fijo de etiquetas y valores del módulo Finanzas.
 */

export const FINANCE_MONTH_STATUSES = ["abierto", "cerrado"] as const;
export const FINANCE_ACCOUNT_KINDS = ["cuenta", "ahorro"] as const;
export const FINANCE_MOVEMENT_KINDS = [
  "ingreso",
  "gasto",
  "transferencia",
  "pago_deuda",
] as const;

export const FINANCE_ACCOUNT_KIND_LABELS = {
  cuenta: "Cuenta",
  ahorro: "Ahorro",
} as const;

export const FINANCE_MOVEMENT_KIND_LABELS = {
  ingreso: "Ingreso",
  gasto: "Gasto",
  transferencia: "Transferencia",
  pago_deuda: "Pago de deuda",
} as const;

export const FINANCE_MONTH_STATUS_LABELS = {
  abierto: "Mes abierto",
  cerrado: "Mes cerrado",
} as const;

export const FINANCE_MOVEMENT_STATUS_LABELS = {
  activo: "Activo",
  anulado: "Anulado",
  pendiente: "Pendiente de sincronizar",
  rechazado: "Rechazado",
} as const;

export const FINANCE_DEBT_STATUS_LABELS = {
  pendiente: "Pendiente",
  saldada: "Saldada",
} as const;

export const RESERVED_CATEGORY_NAMES = {
  imprevistos: "Imprevistos",
  ahorro: "Ahorro",
} as const;

export const RESERVED_CATEGORY_IDS = {
  imprevistos: "00000000-0000-4000-8000-000000000001",
  ahorro: "00000000-0000-4000-8000-000000000002",
} as const;

export function isReservedCategory(category: {
  system_key: string | null;
}): boolean {
  return category.system_key !== null;
}

export function isAhorroCategory(category: {
  system_key: string | null;
}): boolean {
  return category.system_key === "ahorro";
}

export function isExpenseCategory(category: {
  is_expense: boolean;
  system_key?: string | null;
  archived_at?: string | null;
}): boolean {
  return category.is_expense && category.system_key !== "ahorro";
}

export function canEditCategory(category: {
  system_key: string | null;
  archived_at: string | null;
}): boolean {
  return category.system_key === null && category.archived_at === null;
}

export function canArchiveCategory(category: {
  system_key: string | null;
  archived_at: string | null;
}): boolean {
  return category.system_key === null && category.archived_at === null;
}

/**
 * Orden visible del catálogo: categorías reservadas primero (Imprevistos y
 * Ahorro), luego variables activas y por último archivadas; dentro de cada
 * grupo, orden alfabético en español.
 */
export function sortCategories<T extends {
  name: string;
  system_key: string | null;
  archived_at: string | null;
}>(categories: readonly T[]): T[] {
  const reservedOrder: Record<string, number> = {
    imprevistos: 0,
    ahorro: 1,
  };
  return [...categories].sort((a, b) => {
    const aArchived = a.archived_at !== null;
    const bArchived = b.archived_at !== null;
    if (aArchived !== bArchived) {
      return aArchived ? 1 : -1;
    }
    const aReserved = a.system_key ? 0 : 1;
    const bReserved = b.system_key ? 0 : 1;
    if (aReserved !== bReserved) {
      return aReserved - bReserved;
    }
    if (a.system_key && b.system_key) {
      return (reservedOrder[a.system_key] ?? 99) - (reservedOrder[b.system_key] ?? 99);
    }
    return a.name.localeCompare(b.name, "es-CO", { sensitivity: "base" });
  });
}

export function getMovementStatusLabel(movement: {
  voided_at: string | null;
  pending?: boolean;
}): string {
  if (movement.pending) {
    return FINANCE_MOVEMENT_STATUS_LABELS.pendiente;
  }
  if (movement.voided_at !== null) {
    return FINANCE_MOVEMENT_STATUS_LABELS.anulado;
  }
  return FINANCE_MOVEMENT_STATUS_LABELS.activo;
}
