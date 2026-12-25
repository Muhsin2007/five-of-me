import { SIM } from '../config';
import type { Result } from './types';

/** "8.42 s". */
export function seconds(ticks: number): string {
  return `${(ticks / SIM.tickRate).toFixed(2)} s`;
}

/** "3 of me, 8.42 s", or the best round of a lost run. */
export function describeResult(result: Result, guards: number): string {
  if (result.won) return `${result.members} of me, ${seconds(result.timeTicks)}`;
  return `Lost, ${describeRound(result, guards)}`;
}

/** "2 of 4 guards, 40% captured": how far the best round of a lost run got. */
export function describeRound({ kills, captureTicks }: Pick<Result, 'kills' | 'captureTicks'>, guards: number): string {
  return `${kills} of ${guards} guards, ${Math.floor((100 * captureTicks) / SIM.captureTicks)}% captured`;
}

/** "7th of 43 today". The level of the day has a list of its own. */
export function describePlace({ place, of }: { readonly place: number; readonly of: number }, daily = false): string {
  return `${ordinal(place)} of ${of} ${daily ? "on today's level" : 'today'}`;
}

export function ordinal(n: number): string {
  // 11th, 12th and 13th are the exceptions.
  const teen = Math.floor(n / 10) % 10 === 1;
  const ending = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${ending}`;
}
