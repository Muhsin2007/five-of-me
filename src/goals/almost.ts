import type { Result } from '../board/types';
import { GOALS, SIM } from '../config';

/**
 * How close a lost run was: one fact from its best round, or null if there is nothing to say. It only
 * names what was missing. Whether that is close is for the player to judge.
 */
export function almost({ kills, captureTicks }: Pick<Result, 'kills' | 'captureTicks'>, guards: number): string | null {
  if (captureTicks > 0) return `${shortOf(captureTicks)} s short of the capture`;
  const left = guards - kills;
  return kills > 0 && left > 0 && left <= GOALS.closeGuards ? `${left} ${left === 1 ? 'guard' : 'guards'} left` : null;
}

/** Rounded up, so that it never sounds closer than it was. */
function shortOf(captureTicks: number): string {
  return (Math.ceil(((SIM.captureTicks - captureTicks) * 10) / SIM.tickRate) / 10).toFixed(1);
}
