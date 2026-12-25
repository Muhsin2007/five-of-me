import { compareRuns } from '../board/ranking';
import { seconds } from '../board/text';
import type { Result, Run } from '../board/types';
import { SIM } from '../config';
import type { Progress } from '../progress/progress';
import { capitalised, friendName } from './names';

/** Whom to race. There is never more than one ghost. */
export type Race = 'nobody' | 'own' | 'champion' | 'friend';

/**
 * The player's own best win on a map, among the stored runs of that map. The id may point to a run that was
 * deleted, or be missing in progress from before races: then a run with exactly the best result takes its place.
 */
export function ownBest({ best, own }: Progress, mapId: string, runs: readonly Run[]): Run | undefined {
  const mine = runs.filter((run) => run.won && run.source === 'player');
  const result = best[mapId];
  return mine.find((run) => run.id === own[mapId])
    ?? (result?.won ? mine.find((run) => run.members === result.members && run.timeTicks === result.timeTicks) : undefined);
}

/**
 * True once the ghost's result cannot be beaten in this run any more: it needed fewer members, or even a
 * capture without a break would end later. The opposite is never certain before the win.
 */
export function isBehind({ round, tick, capture }: { round: number; tick: number; capture: number }, ghost: Result): boolean {
  if (round !== ghost.members) return round > ghost.members;
  return tick + SIM.captureTicks - capture > ghost.timeTicks;
}

/** How a race against a friend ended. The order is the one of the leaderboard. */
export function describeDuel(mine: Result, friend: Result & Pick<Run, 'nick'>): string {
  const name = friendName(friend.nick);
  const ahead = `${capitalised(name)} stays ahead`;
  if (!mine.won) return ahead;
  const order = compareRuns({ ...mine, createdAt: 0 }, { ...friend, createdAt: 0 });
  if (order === 0) return `You and ${name} are level`;
  if (mine.members !== friend.members) {
    return order < 0 ? `You beat ${name} with ${mine.members} against ${friend.members}`
      : `${ahead} with ${friend.members} against ${mine.members}`;
  }
  const by = seconds(Math.abs(mine.timeTicks - friend.timeTicks));
  return order < 0 ? `You beat ${name} by ${by}` : `${ahead} by ${by}`;
}
