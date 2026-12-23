import { SIM } from '../config';
import type { Run } from './types';

export interface MapStats {
  readonly mapId: string;
  readonly runs: number;
  readonly wins: number;
  /** Index 0 = won with 1 member, index 4 = won with 5 members. */
  readonly winsByMembers: readonly number[];
  /** Median time of the won runs in seconds, or null without a win. */
  readonly medianWinSeconds: number | null;
}

export function statsByMap(runs: readonly Run[], mapIds: readonly string[]): MapStats[] {
  const requestedMapIds = new Set(mapIds);
  const runsByMap = new Map<string, Run[]>();

  for (const run of runs) {
    if (run.source !== 'player' || !requestedMapIds.has(run.mapId)) continue;

    const mapRuns = runsByMap.get(run.mapId);
    if (mapRuns) {
      mapRuns.push(run);
    } else {
      runsByMap.set(run.mapId, [run]);
    }
  }

  return mapIds.map((mapId) => {
    const mapRuns = runsByMap.get(mapId) ?? [];
    const wins = mapRuns.filter((run) => run.won);
    const winsByMembers = [0, 0, 0, 0, 0];

    for (const run of wins) {
      if (run.members >= 1 && run.members <= winsByMembers.length) {
        const index = run.members - 1;
        winsByMembers[index] = winsByMembers[index]! + 1;
      }
    }

    const winSeconds = wins.map((run) => run.timeTicks / SIM.tickRate).sort((a, b) => a - b);
    const middle = Math.floor(winSeconds.length / 2);
    const medianWinSeconds = winSeconds.length === 0
      ? null
      : winSeconds.length % 2 === 1
        ? winSeconds[middle]!
        : (winSeconds[middle - 1]! + winSeconds[middle]!) / 2;

    return {
      mapId,
      runs: mapRuns.length,
      wins: wins.length,
      winsByMembers,
      medianWinSeconds,
    };
  });
}