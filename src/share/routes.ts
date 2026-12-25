import { decodeRun } from '../board/record';
import type { Run } from '../board/types';
import { getMap } from '../maps';
import { openLastRound, stepRecorded } from '../replay/resimulate';

/** Ticks between two points of a route. */
const EVERY = 3;

export interface Route {
  readonly points: readonly { readonly x: number; readonly y: number }[];
  /** False if the member fell. */
  readonly alive: boolean;
}

/** Where every member went in the last round, in map units. The run has to be a verified one. */
export function routesOf(run: Run): Route[] {
  const map = getMap(run.mapId);
  const rounds = decodeRun(run);
  const state = openLastRound(map, rounds);
  const points = state.sim.members.map(() => [{ x: map.spawn.x, y: map.spawn.y }]);
  while (state.sim.outcome === 'running') {
    stepRecorded(state, rounds.at(-1)!);
    const last = state.sim.outcome !== 'running';
    state.sim.members.forEach((member, i) => {
      if (member.alive && (last || state.sim.tick % EVERY === 0)) points[i]!.push({ x: member.x, y: member.y });
    });
  }
  return state.sim.members.map(({ alive }, i) => ({ points: points[i]!, alive }));
}
