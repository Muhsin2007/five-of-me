import { SIM } from '../config';
import type { RunState } from '../sim/run';
import type { SimState } from '../sim/types';
import type { Cue } from './sounds';

/** Ticks of capture progress between two notes. */
const CAPTURE_STEP = 15;

export interface Heard {
  readonly cue: Cue;
  /** Multiplies every pitch, for sounds that rise. */
  readonly pitch: number;
}

const heard = (cue: Cue, pitch = 1): Heard => ({ cue, pitch });

/** What the last simulation step sounds like. Call it once after every step. */
export function cuesOf(run: RunState): Heard[] {
  const { sim } = run;
  const list: Heard[] = [];
  for (const event of sim.events) {
    if (event.type === 'shot') list.push(heard(event.by === 'guard' ? 'guardShot' : 'shot'));
    else if (event.type === 'guardDied') list.push(heard('hit'));
    else list.push(heard(event.type));
  }
  if (sim.capturing && sim.capture % CAPTURE_STEP === 0) {
    list.push(heard('capture', 1 + sim.capture / SIM.captureTicks));
  }
  const left = SIM.roundTicks - sim.tick;
  const { tickRate } = SIM;
  if (sim.outcome === 'running' && left <= 3 * tickRate && left % tickRate === 0) list.push(heard('lastSeconds'));
  if (sim.outcome === 'won') list.push(heard('win'));
  else if (run.finished) list.push(heard('loss'));
  return list;
}

/** How close the next guard is to shooting: 0 nobody aims, 1 the shot. */
export function tensionOf(sim: SimState): number {
  if (sim.outcome !== 'running') return 0;
  return sim.guards.reduce((most, guard) =>
    guard.alive && guard.mode === 'locked' ? Math.max(most, Math.min(1, guard.timer / SIM.guardAimTicks)) : most, 0);
}
