import type { Result, Run } from './types';

export const TOP = 10;

type Ranked = Result & Pick<Run, 'createdAt'>;

/** Negative if a ranks above b. */
export function compareRuns(a: Ranked, b: Ranked): number {
  if (a.won !== b.won) return a.won ? -1 : 1;
  const byResult = a.won
    ? a.members - b.members || a.timeTicks - b.timeTicks
    : b.kills - a.kills || b.captureTicks - a.captureTicks;
  return byResult || a.createdAt - b.createdAt;
}

/** True if both times are on the same calendar day where this device is. */
export function isSameLocalDay(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

export function playedOn(runs: readonly Run[], day: number): Run[] {
  return runs.filter((run) => run.source === 'player' && isSameLocalDay(run.createdAt, day));
}

/** The runs of a level of the day: only those that were started as that. */
export function playedAsDaily(runs: readonly Run[], day: string): Run[] {
  return runs.filter((run) => run.day === day);
}

/** The runs that a run is compared with after it: of the same day, or of the same level of the day. */
export function rivalsOf(run: Run, runs: readonly Run[]): Run[] {
  return run.day ? playedAsDaily(runs, run.day) : playedOn(runs, run.createdAt);
}

/** The other players' runs above and below a run, best first. The run itself may be among them or not. */
export function neighbours(run: Run, others: readonly Run[]): { above: Run[]; below: Run[] } {
  const rivals = others.filter((other) => other.source === 'player' && other.id !== run.id).sort(compareRuns);
  // A run that is equal in every way was there first.
  const above = rivals.filter((other) => compareRuns(other, run) <= 0);
  return { above, below: rivals.slice(above.length) };
}

/** "#7 of 43": the place of a run among the others. */
export function placeAmong(run: Run, others: readonly Run[]): { place: number; of: number } {
  const { above, below } = neighbours(run, others);
  return { place: above.length + 1, of: above.length + below.length + 1 };
}

/**
 * The wins on a map, best first. Demo runs come after all players: they are only
 * the ones to beat until somebody has won there.
 */
export function winsToBeat(runs: readonly Run[]): Run[] {
  const wins = runs.filter((run) => run.won).sort(compareRuns);
  return [...wins.filter((run) => run.source === 'player'), ...wins.filter((run) => run.source === 'demo')];
}

/** What to show behind the menu, best first: the runs of that day, then the demo runs. */
export function runsToShow(runs: readonly Run[], day: number): Run[] {
  return [...playedOn(runs, day).sort(compareRuns), ...runs.filter((run) => run.source === 'demo').sort(compareRuns)];
}

export interface Row {
  readonly run: Run;
  /** Place among players, or null for a demo run. */
  readonly place: number | null;
}

/**
 * The rows to show: the ten best, plus the player's own row if it is lower.
 * Demo runs only fill places that players have not taken yet, and have no number.
 */
export function boardRows(runs: readonly Run[], ownId: string | null): { top: Row[]; own: Row | null } {
  const players = runs.filter((run) => run.source === 'player').sort(compareRuns);
  const demos = runs.filter((run) => run.source === 'demo').sort(compareRuns);
  const ranked: Row[] = players.map((run, i) => ({ run, place: i + 1 }));
  const fill: Row[] = demos.slice(0, Math.max(0, TOP - players.length)).map((run) => ({ run, place: null }));
  const top = [...ranked.slice(0, TOP), ...fill].sort((a, b) => compareRuns(a.run, b.run));
  return { top, own: ranked.slice(TOP).find((row) => row.run.id === ownId) ?? null };
}
