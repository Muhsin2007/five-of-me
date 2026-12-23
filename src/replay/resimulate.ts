import type { MapData } from '../maps/types';
import { createRun, isLiveAlive, nextRound, stepRun } from '../sim/run';
import type { RunState } from '../sim/run';
import type { Input } from '../sim/types';
import { RecordingError } from './encoding';

/** Input for ticks after the live player's death. stepRun ignores it. */
const NOBODY: Input = { x: 0, y: 0, fire: false };

/** Advances the round by one tick, with the live player taken from a recording. */
export function stepRecorded(run: RunState, round: readonly Input[]): void {
  const input = round[run.sim.tick];
  if (!input && isLiveAlive(run)) throw new RecordingError(`Round ${run.round} stops before the player does`);
  stepRun(run, input ?? NOBODY);
}

/**
 * Plays every round but the last from its inputs. The result stands at the
 * start of the last round, exactly as the player had it.
 */
export function openLastRound(map: MapData, rounds: readonly (readonly Input[])[]): RunState {
  if (rounds.length === 0) throw new RecordingError('The run has no rounds');
  const run = createRun(map);
  for (const round of rounds.slice(0, -1)) {
    finishRound(run, round);
    if (run.finished) throw new RecordingError(`The run was already over after round ${run.round}`);
    nextRound(run);
  }
  return run;
}

/** Plays a whole run. Throws a RecordingError unless the inputs fit it exactly. */
export function resimulate(map: MapData, rounds: readonly (readonly Input[])[]): RunState {
  const run = openLastRound(map, rounds);
  finishRound(run, rounds[rounds.length - 1]!);
  if (!run.finished) throw new RecordingError('The run is not finished');
  return run;
}

function finishRound(run: RunState, round: readonly Input[]): void {
  while (run.sim.outcome === 'running') stepRecorded(run, round);
  if (run.current.length !== round.length) {
    throw new RecordingError(`Round ${run.round} goes on after its end`);
  }
}
