import { MAPS } from '../maps';
import type { MapData } from '../maps/types';

const DAY_MS = 86_400_000;

/** The calendar date where this device is: "2026-12-25". */
export function dayOf(time: number): string {
  const date = new Date(time);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Whether the text is a date of the calendar, written as dayOf does. */
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

/**
 * The level of a day. The same date gives the same level everywhere. Nine days in a row, counted from a
 * fixed start, bring all nine levels, and no level comes twice running.
 */
export function levelOfDay(day: string): MapData {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);
  return MAPS[(n * 5 + Math.floor(n / MAPS.length) * 2) % MAPS.length]!;
}
