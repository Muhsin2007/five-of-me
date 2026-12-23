import type { MapData } from '../maps/types';
import { SIM } from '../config';
import { createState, step } from './sim';
import type { Input, SimState } from './types';

/**
 * A run: up to five rounds on one map. Pure logic, no clock and no rendering,
 * so the game, the tests and the leaderboard verification share it.
 */
export interface RunState {
  readonly map: MapData;
  /** Recorded inputs of finished rounds, one per clone. */
  recordings: Input[][];
  /** Inputs of the round being played. */
  current: Input[];
  sim: SimState;
  /** 1-based round number. The team has exactly this many members. */
  round: number;
  finished: boolean;
  /** Most guards eliminated in one round of this run. */
  bestKills: number;
  /** Most capture ticks reached in one round of this run. */
  bestCapture: number;
}

export function createRun(map: MapData): RunState {
  return {
    map, recordings: [], current: [], sim: createState(map, 1), round: 1, finished: false,
    bestKills: 0, bestCapture: 0,
  };
}

/** Index of the live player: always the last member. */
export function liveIndex(run: RunState): number {
  return run.round - 1;
}

export function isLiveAlive(run: RunState): boolean {
  return run.sim.members[liveIndex(run)]!.alive;
}

/** Advance the round by one tick. The live input is recorded while the player lives. */
export function stepRun(run: RunState, live: Input): void {
  if (run.sim.outcome !== 'running') return;
  const tick = run.sim.tick;
  const inputs: (Input | null)[] = run.recordings.map((r) => r[tick] ?? null);
  if (isLiveAlive(run)) {
    run.current.push(live);
    inputs.push(live);
  } else {
    inputs.push(null);
  }
  const { outcome, kills, capture } = step(run.sim, inputs);
  run.bestKills = Math.max(run.bestKills, kills);
  run.bestCapture = Math.max(run.bestCapture, capture);
  run.finished = outcome === 'won' || (outcome === 'lost' && run.round >= SIM.maxMembers);
}

/** After a lost round, turn the live player into a clone and start the next round. */
export function nextRound(run: RunState): void {
  if (run.finished || run.sim.outcome !== 'lost') throw new Error('The round is not over');
  run.recordings.push(run.current);
  run.current = [];
  run.round += 1;
  run.sim = createState(run.map, run.round);
}
