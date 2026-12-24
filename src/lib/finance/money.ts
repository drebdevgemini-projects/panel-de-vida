/**
 * Montos COP enteros: validación, formato y parseo de entradas.
 */

export const MAX_FINANCE_AMOUNT = 999_999_999_999;

export function isValidFinanceAmount(
  value: number,
  options: { allowZero?: boolean } = {},
): boolean {
  if (!Number.isSafeInteger(value)) {
    return false;
  }
  const min = options.allowZero === false ? 1 : 0;
  return value >= min && value <= MAX_FINANCE_AMOUNT;
}

/**
 * Formatea un entero COP con separadores de miles: `$ 1.250.000`.
 * Los negativos se muestran como `-$ 1.250.000`.
 */
export function formatCop(amount: number): string {
  if (!Number.isFinite(amount)) {
    return "$ 0";
  }
  const sign = amount < 0 ? "-" : "";
  const absolute = Math.round(Math.abs(amount));
  const digits = String(absolute).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}$ ${digits}`;
}

/**
 * Convierte lo escrito por una persona en un entero COP.
 * Acepta dígitos con puntos de miles (`350.000`), sin decimales ni signos.
 */
export function parseCopInput(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? value : null;
  }
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim().replace(/\s+/g, "");
  if (trimmed === "") {
    return null;
  }
  if (!/^\d+$/.test(trimmed) && !/^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    return null;
  }
  const digits = trimmed.replace(/\./g, "");
  if (digits.length > 13) {
    return null;
  }
  const parsed = Number(digits);
  return Number.isSafeInteger(parsed) && parsed <= MAX_FINANCE_AMOUNT
    ? parsed
    : null;
}

/** Porcentaje entero usado de un presupuesto; `null` si no hay disponible. */
export function calculateUsagePercent(
  spent: number,
  available: number,
): number | null {
  if (available <= 0) {
    return spent > 0 ? 100 : null;
  }
  return Math.max(0, Math.round((spent / available) * 100));
}

export function sumAmounts(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => total + amount, 0);
}
