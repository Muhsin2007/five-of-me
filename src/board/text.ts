import { SIM } from '../config';
import type { Result } from './types';

/** "3 of me - 8.42 s", or the best round of a lost run. */
export function describeResult(result: Result, guards: number): string {
  if (result.won) return `${result.members} of me - ${(result.timeTicks / SIM.tickRate).toFixed(2)} s`;
  const percent = Math.floor((100 * result.captureTicks) / SIM.captureTicks);
  return `Lost - ${result.kills}/${guards} guards, ${percent}% captured`;
}
