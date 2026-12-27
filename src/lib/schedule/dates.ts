/**
 * Utilidades de fecha para Horario semanal.
 * Las fechas de calendario viajan como `YYYY-MM-DD` y se manipulan en UTC
 * para evitar corrimientos por zona horaria. "Hoy" se calcula en Bogotá.
 * La semana va de lunes a domingo y cada semana pertenece al semestre en que
 * cae su lunes.
 */

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const SEMESTER_KEY_PATTERN = /^(\d{4})-([12])$/;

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

export type SemesterHalf = 1 | 2;

export type SemesterRange = {
  key: string;
  year: number;
  half: SemesterHalf;
  startIso: string;
  endIso: string;
};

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

/** Día ISO: 1 = lunes … 7 = domingo. */
export function getIsoWeekday(isoDate: string): number {
  const date = parseIsoDate(isoDate);
  if (!date) {
    throw new Error("Fecha ISO inválida.");
  }
  const day = date.getUTCDay();
  return day === 0 ? 7 : day;
}

export function getMondayOfWeekIso(isoDate: string): string {
  const weekday = getIsoWeekday(isoDate);
  return addDaysIso(isoDate, 1 - weekday);
}

export function getWeekEndIso(mondayIso: string): string {
  return addDaysIso(mondayIso, 6);
}

export function getWeekDays(mondayIso: string): string[] {
  if (!isMondayIso(mondayIso)) {
    throw new Error("La fecha debe ser un lunes.");
  }
  return Array.from({ length: 7 }, (_, index) =>
    addDaysIso(mondayIso, index),
  );
}

export function isMondayIso(isoDate: string): boolean {
  if (!isValidIsoDate(isoDate)) {
    return false;
  }
  return getIsoWeekday(isoDate) === 1;
}

export function getPreviousWeekIso(mondayIso: string): string {
  return addDaysIso(mondayIso, -7);
}

export function getNextWeekIso(mondayIso: string): string {
  return addDaysIso(mondayIso, 7);
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = parseIsoDate(fromIso);
  const to = parseIsoDate(toIso);
  if (!from || !to) {
    throw new Error("Fecha ISO inválida.");
  }
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function eachDateIso(fromIso: string, toIso: string): string[] {
  const total = daysBetweenIso(fromIso, toIso);
  if (total < 0) {
    return [];
  }
  return Array.from({ length: total + 1 }, (_, index) =>
    addDaysIso(fromIso, index),
  );
}

/** Número de semana ISO y su año ISO (el del jueves de la semana). */
export function getIsoWeekInfo(isoDate: string): {
  year: number;
  week: number;
} {
  const date = parseIsoDate(isoDate);
  if (!date) {
    throw new Error("Fecha ISO inválida.");
  }
  const weekday = getIsoWeekday(isoDate);
  const thursday = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + (4 - weekday),
    ),
  );
  const year = thursday.getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const dayOfYear =
    Math.floor((thursday.getTime() - yearStart) / 86_400_000) + 1;
  return { year, week: Math.floor((dayOfYear - 1) / 7) + 1 };
}

export function formatWeekNumberLabel(isoDate: string): string {
  const { week } = getIsoWeekInfo(isoDate);
  return `S${String(week).padStart(2, "0")}`;
}

export function isValidSemesterKey(value: string): boolean {
  const match = SEMESTER_KEY_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  return year >= 2000 && year <= 2200;
}

export function parseSemesterKey(value: string): {
  year: number;
  half: SemesterHalf;
} | null {
  const match = SEMESTER_KEY_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  if (year < 2000 || year > 2200) {
    return null;
  }
  return { year, half: match[2] === "2" ? 2 : 1 };
}

export function getSemesterKey(year: number, half: SemesterHalf): string {
  return `${year}-${half}`;
}

export function getSemesterFromDate(isoDate: string): string {
  const date = parseIsoDate(isoDate);
  if (!date) {
    throw new Error("Fecha ISO inválida.");
  }
  const year = date.getUTCFullYear();
  const half: SemesterHalf = date.getUTCMonth() + 1 <= 6 ? 1 : 2;
  return getSemesterKey(year, half);
}

export function getCurrentSemesterKey(todayIso: string): string {
  return getSemesterFromDate(todayIso);
}

export function getSemesterForWeek(mondayIso: string): string {
  if (!isMondayIso(mondayIso)) {
    throw new Error("La fecha debe ser un lunes.");
  }
  return getSemesterFromDate(mondayIso);
}

export function getSemesterRange(key: string): SemesterRange {
  const parsed = parseSemesterKey(key);
  if (!parsed) {
    throw new Error("Semestre inválido.");
  }
  const { year, half } = parsed;
  return {
    key,
    year,
    half,
    startIso: half === 1 ? `${year}-01-01` : `${year}-07-01`,
    endIso: half === 1 ? `${year}-06-30` : `${year}-12-31`,
  };
}

export function getSemesterLabel(key: string): string {
  const { year, half } = getSemesterRange(key);
  return half === 1
    ? `Enero–Junio ${year}`
    : `Julio–Diciembre ${year}`;
}

/** Lunes de las semanas cuyo lunes cae dentro del semestre, ascendente. */
export function getSemesterWeeks(key: string): string[] {
  const { startIso, endIso } = getSemesterRange(key);
  const mondays: string[] = [];
  for (const isoDate of eachDateIso(startIso, endIso)) {
    if (getIsoWeekday(isoDate) === 1) {
      mondays.push(isoDate);
    }
  }
  return mondays;
}

/** Igual que `getSemesterWeeks`, con las semanas recientes primero. */
export function getSemesterWeeksRecentFirst(key: string): string[] {
  return [...getSemesterWeeks(key)].reverse();
}

export function normalizeWeekParam(
  value: string | null | undefined,
  todayIso: string,
): string {
  const fallback = getMondayOfWeekIso(todayIso);
  if (!value || !isValidIsoDate(value)) {
    return fallback;
  }
  return getMondayOfWeekIso(value);
}

export function normalizeSemesterParam(
  value: string | null | undefined,
  todayIso: string,
): string {
  const fallback = getCurrentSemesterKey(todayIso);
  if (!value || !isValidSemesterKey(value)) {
    return fallback;
  }
  return value;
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
  const endIso = addDaysIso(mondayIso, 6);
  const startDate = parseIsoDate(mondayIso);
  const endDate = parseIsoDate(endIso);
  if (!startDate || !endDate) {
    return "";
  }
  if (startDate.getUTCFullYear() !== endDate.getUTCFullYear()) {
    return `${formatDayMonth(mondayIso)} ${startDate.getUTCFullYear()} – ${formatDayMonth(endIso)} ${endDate.getUTCFullYear()}`;
  }
  return `${formatDayMonth(mondayIso)} – ${formatDayMonth(endIso)}`;
}

/** Hora en formato de 12 horas con `a. m.` / `p. m.`. */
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

/** Normaliza `HH:MM:SS` de Postgres al valor `HH:MM` de `<input type="time">`. */
export function toTimeInputValue(time: string | null | undefined): string {
  if (!time) {
    return "";
  }
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(time);
  return match ? `${match[1]}:${match[2]}` : "";
}

/** Convierte minutos del día (`0`–`1439`) a `HH:MM`. */
export function minutesToTimeInputValue(totalMinutes: number): string {
  if (
    !Number.isInteger(totalMinutes) ||
    totalMinutes < 0 ||
    totalMinutes > 1439
  ) {
    return "";
  }
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
}

/** Deriva la hora de fin `HH:MM` desde hora de inicio y duración en minutos. */
export function deriveEndTimeInputValue(
  startTime: string | null | undefined,
  durationMinutes: number | null | undefined,
): string {
  const normalizedStart = toTimeInputValue(startTime);
  if (!normalizedStart || !durationMinutes || durationMinutes <= 0) {
    return "";
  }
  const [h, m] = normalizedStart.split(":").map(Number);
  if (h === undefined || m === undefined) {
    return "";
  }
  return minutesToTimeInputValue(h * 60 + m + durationMinutes);
}

/** Calcula la duración en minutos entre `startTime` y `endTime` (`HH:MM`). */
export function computeDurationMinutesFromRange(
  startTime: string | null | undefined,
  endTime: string | null | undefined,
): number | null {
  const start = toTimeInputValue(startTime);
  const end = toTimeInputValue(endTime);
  if (!start || !end) {
    return null;
  }
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (
    sh === undefined ||
    sm === undefined ||
    eh === undefined ||
    em === undefined
  ) {
    return null;
  }
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : null;
}

export function getTimeInputLabel(time: string | null | undefined): string {
  return time ? formatTimeLabel(time) : "Sin hora";
}

/** Etiqueta de hora o rango (`8:00 a. m. – 10:30 a. m.`, `8:00 a. m.` o `Sin hora`). */
export function formatTimeRangeLabel(
  startTime: string | null | undefined,
  durationMinutes?: number | null,
): string {
  const startLabel = formatTimeLabel(startTime);
  if (!startLabel) {
    return "Sin hora";
  }
  if (!durationMinutes || durationMinutes <= 0) {
    return startLabel;
  }
  const endInput = deriveEndTimeInputValue(startTime, durationMinutes);
  const endLabel = formatTimeLabel(endInput);
  return endLabel ? `${startLabel} – ${endLabel}` : startLabel;
}
