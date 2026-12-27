/**
 * Utilidades de fecha para Estudio bíblico.
 * Las fechas de calendario viajan como `YYYY-MM-DD` y se manipulan en UTC
 * para evitar corrimientos por zona horaria. "Hoy" se calcula en Bogotá.
 */

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_START_PATTERN = /^(\d{4})-(\d{2})-01$/;

const DIAS = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
] as const;

const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] as const;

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

export function getWeekEndIso(mondayIso: string): string {
  return addDaysIso(mondayIso, 6);
}

export function getThursdayIso(mondayIso: string): string {
  return addDaysIso(mondayIso, 3);
}

export function isMondayIso(isoDate: string): boolean {
  const date = parseIsoDate(isoDate);
  return date !== null && date.getUTCDay() === 1;
}

export function isIsoDateInWeek(dateIso: string, mondayIso: string): boolean {
  if (!isValidIsoDate(dateIso) || !isMondayIso(mondayIso)) {
    return false;
  }
  return dateIso >= mondayIso && dateIso <= getWeekEndIso(mondayIso);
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
  if (!date) {
    throw new Error("Mes inválido.");
  }
  return toIsoDate(
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1)),
  );
}

/** Lunes del mes: cada semana pertenece al mes en que cae su lunes. */
export function getMondaysInMonth(monthStartIso: string): string[] {
  const date = parseIsoDate(monthStartIso);
  if (!date || date.getUTCDate() !== 1) {
    throw new Error("El mes debe ser el día 1.");
  }
  const year = date.getUTCFullYear();
  const monthIndex = date.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const mondays: string[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const current = new Date(Date.UTC(year, monthIndex, day));
    if (current.getUTCDay() === 1) {
      mondays.push(toIsoDate(current));
    }
  }
  return mondays;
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

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("es-CO") + text.slice(1);
}

export function formatMonthLabel(monthStartIso: string): string {
  const date = parseIsoDate(monthStartIso);
  if (!date) {
    return "";
  }
  return capitalize(
    `${MESES[date.getUTCMonth()]} de ${date.getUTCFullYear()}`,
  );
}

export function formatDayMonth(isoDate: string): string {
  const date = parseIsoDate(isoDate);
  if (!date) {
    return "";
  }
  return `${date.getUTCDate()} ${MESES_CORTOS[date.getUTCMonth()]}`;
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
  return `${DIAS[date.getUTCDay()]} ${date.getUTCDate()} de ${MESES[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
}

export function formatWeekRange(mondayIso: string): string {
  return `${formatDayMonth(mondayIso)} – ${formatDayMonth(getWeekEndIso(mondayIso))}`;
}

export function formatTimeLabel(time: string | null | undefined): string {
  if (!time) {
    return "";
  }
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) {
    return "";
  }
  const hours = Number(match[1]);
  const minutes = match[2];
  if (hours > 23) {
    return "";
  }
  const suffix = hours >= 12 ? "p. m." : "a. m.";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${minutes} ${suffix}`;
}

/**
 * Normaliza una hora de Postgres (`HH:MM:SS`) al valor `HH:MM` que espera
 * un `<input type="time">` y el validador del formulario.
 */
export function toTimeInputValue(time: string | null | undefined): string {
  if (!time) {
    return "";
  }
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(time);
  return match ? `${match[1]}:${match[2]}` : "";
}

export function formatBogotaDateFromTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return formatDateShort(getBogotaTodayIso(date));
}

export function formatStudyDateTime(
  dateIso: string,
  time?: string | null,
  endTime?: string | null,
): string {
  const dateLabel = formatDateShort(dateIso);
  const startLabel = formatTimeLabel(time);
  const endLabel = startLabel ? formatTimeLabel(endTime) : "";
  if (!dateLabel) {
    return "";
  }
  if (!startLabel) {
    return dateLabel;
  }
  return endLabel
    ? `${dateLabel} · ${startLabel} – ${endLabel}`
    : `${dateLabel} · ${startLabel}`;
}
