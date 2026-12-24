/**
 * Utilidades de fecha y mes calendario para Finanzas.
 * Las fechas viajan como `YYYY-MM-DD`; los meses como el día 1 (`YYYY-MM-01`).
 * "Hoy" se calcula en America/Bogota.
 */

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_START_PATTERN = /^(\d{4})-(\d{2})-01$/;

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] as const;

export function parseIsoDate(value: string): Date | null {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

export function toIsoDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const date = parseIsoDate(isoDate);
  if (!date) {
    throw new Error("Fecha ISO inválida.");
  }
  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDate(date);
}

export function isValidMonthStart(value: string): boolean {
  const match = MONTH_START_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12 || year < 2000 || year > 2200) {
    return false;
  }
  return parseIsoDate(value) !== null;
}

export function getMonthStartFromKey(monthKey: string): string | null {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    return null;
  }
  const candidate = `${monthKey}-01`;
  return isValidMonthStart(candidate) ? candidate : null;
}

export function getMonthKeyFromStart(monthStartIso: string): string {
  return monthStartIso.slice(0, 7);
}

export function addMonthsToStart(monthStartIso: string, delta: number): string {
  const date = parseIsoDate(monthStartIso);
  if (!date || date.getUTCDate() !== 1) {
    throw new Error("Mes inválido.");
  }
  return toIsoDate(
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1)),
  );
}

export function getPreviousMonthStart(monthStartIso: string): string {
  return addMonthsToStart(monthStartIso, -1);
}

export function getNextMonthStart(monthStartIso: string): string {
  return addMonthsToStart(monthStartIso, 1);
}

export function getMonthEndIso(monthStartIso: string): string {
  const date = parseIsoDate(monthStartIso);
  if (!date || date.getUTCDate() !== 1) {
    throw new Error("Mes inválido.");
  }
  return toIsoDate(
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)),
  );
}

export function isIsoDateInMonth(dateIso: string, monthStartIso: string): boolean {
  return (
    isValidIsoDate(dateIso) &&
    isValidMonthStart(monthStartIso) &&
    dateIso.slice(0, 7) === monthStartIso.slice(0, 7)
  );
}

/** Fecha actual en America/Bogota como `YYYY-MM-DD`. */
export function getBogotaTodayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) {
    throw new Error("No se pudo calcular la fecha local.");
  }
  return `${year}-${month}-${day}`;
}

export function getBogotaCurrentMonthStart(now: Date = new Date()): string {
  return `${getBogotaTodayIso(now).slice(0, 7)}-01`;
}

export function formatMonthLabel(monthStartIso: string): string {
  const date = parseIsoDate(monthStartIso);
  if (!date) {
    return "";
  }
  const label = `${MESES[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
  return label.charAt(0).toLocaleUpperCase("es-CO") + label.slice(1);
}

export function formatDateShort(isoDate: string): string {
  const date = parseIsoDate(isoDate);
  if (!date) {
    return "";
  }
  return `${DIAS_CORTOS[date.getUTCDay()]} ${date.getUTCDate()} ${MESES_CORTOS[date.getUTCMonth()]}`;
}

export function formatDateLong(isoDate: string): string {
  const date = parseIsoDate(isoDate);
  if (!date) {
    return "";
  }
  return `${date.getUTCDate()} de ${MESES[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
}

export function formatMonthKeyLabel(monthKey: string): string {
  const start = getMonthStartFromKey(monthKey);
  return start ? formatMonthLabel(start) : "";
}

/** Fecha de cierre válida: dentro del mes y no posterior a hoy en Bogotá. */
export function isValidCloseDate(
  monthStartIso: string,
  closeDateIso: string,
  todayIso: string = getBogotaTodayIso(),
): boolean {
  return (
    isIsoDateInMonth(closeDateIso, monthStartIso) &&
    isValidIsoDate(todayIso) &&
    closeDateIso <= todayIso
  );
}
