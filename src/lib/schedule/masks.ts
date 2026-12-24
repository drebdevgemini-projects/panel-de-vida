import { getWeekdayShortLabel } from "./catalog.ts";
import { isValidIsoDate, getIsoWeekday } from "./dates.ts";

/**
 * Máscara de días: bits 0..6 = lunes..domingo (ISO 1..7).
 * Un bit encendido indica que la actividad fija se repite ese día.
 */

export function weekdaysToMask(days: readonly number[]): number {
  let mask = 0;
  for (const day of days) {
    if (!Number.isInteger(day) || day < 1 || day > 7) {
      throw new Error("Día de la semana inválido.");
    }
    mask |= 1 << (day - 1);
  }
  return mask;
}

export function maskToWeekdays(mask: number): number[] {
  if (!isValidWeekdayMask(mask)) {
    return [];
  }
  const days: number[] = [];
  for (let day = 1; day <= 7; day += 1) {
    if ((mask & (1 << (day - 1))) !== 0) {
      days.push(day);
    }
  }
  return days;
}

export function isValidWeekdayMask(mask: number): boolean {
  return Number.isInteger(mask) && mask >= 1 && mask <= 127;
}

export function maskHasWeekday(mask: number, weekday: number): boolean {
  if (!isValidWeekdayMask(mask) || !Number.isInteger(weekday)) {
    return false;
  }
  if (weekday < 1 || weekday > 7) {
    return false;
  }
  return (mask & (1 << (weekday - 1))) !== 0;
}

export function maskHasDate(mask: number, isoDate: string): boolean {
  if (!isValidIsoDate(isoDate)) {
    return false;
  }
  return maskHasWeekday(mask, getIsoWeekday(isoDate));
}

export function formatWeekdayMaskLabel(mask: number): string {
  return maskToWeekdays(mask)
    .map((day) => getWeekdayShortLabel(day))
    .join(", ");
}
