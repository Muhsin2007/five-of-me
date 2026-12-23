import type { Result } from './types';

/** One short piece of advice after a lost run, chosen by what went wrong. */
export function hintFor(result: Pick<Result, 'kills' | 'captureTicks'>, guards: number, sites = 1): string {
  if (sites > 1 && result.kills > 0) return 'Both circles need one of you at the same time.';
  if (result.captureTicks > 0) return 'Stay in the circle until its ring is full. Your copies can cover you.';
  if (result.kills === 0) return 'Copies replay your moves. Let one of them distract the guard.';
  if (result.kills >= guards) return 'The way is free. Go for the circle earlier next time.';
  return 'A guard aims at one of you at a time. Shoot it while it looks at a copy.';
}
