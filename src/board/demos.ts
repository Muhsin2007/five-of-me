import { SIM } from '../config';
import demoRuns from './demo-runs.json';
import { isRun } from './record';
import type { Run } from './types';

/** A run as JSON: the bytes of every round are base64 text. */
export type PackedRun = Omit<Run, 'rounds'> & { rounds: string[] };

export function packRun(run: Run): PackedRun {
  return { ...run, rounds: run.rounds.map((bytes) => btoa(String.fromCharCode(...bytes))) };
}

export function unpackRun(packed: PackedRun): Run {
  return { ...packed, rounds: packed.rounds.map((text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))) };
}

/**
 * The sample runs that ship with the game, played by the bots of
 * scripts/demo-runs.ts. Recordings of another simulation version are left out:
 * they would no longer end the same way.
 */
export function loadDemoRuns(): Run[] {
  return (demoRuns as PackedRun[])
    .filter((run) => run.simVersion === SIM.version)
    .map(unpackRun)
    .filter(isRun);
}
