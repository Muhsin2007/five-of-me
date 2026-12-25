import { SIM, isTuned } from '../config';
import { isDay } from '../goals/day';
import { getMap } from '../maps';
import { decodeRound, encodeRound } from '../replay/encoding';
import { resimulate } from '../replay/resimulate';
import type { RunState } from '../sim/run';
import type { Input } from '../sim/types';
import { DEFAULT_NICK, isValidNick } from './nick';
import type { Result, Run } from './types';

/** The run is not what it claims to be. */
export class VerificationError extends Error {
  override name = 'VerificationError';
}

export function resultOf(run: RunState): Result {
  if (!run.finished) throw new Error('The run is not over');
  const won = run.sim.outcome === 'won';
  return {
    won,
    members: run.round,
    timeTicks: won ? run.sim.tick : SIM.roundTicks,
    kills: run.bestKills,
    captureTicks: run.bestCapture,
  };
}

/** Builds the record of a finished run. It still has to pass verifyRun. */
export function recordRun(
  run: RunState,
  about: { nick?: string; createdAt: number; source: Run['source']; id?: string; day?: string | null },
): Run {
  if (run.practice) throw new VerificationError('The run was played with changed numbers or a repeated round');
  return {
    id: about.id ?? newId(about.createdAt),
    nick: about.nick ?? DEFAULT_NICK,
    ...resultOf(run),
    mapId: run.map.id,
    simVersion: SIM.version,
    createdAt: about.createdAt,
    source: about.source,
    ...(about.day ? { day: about.day } : {}),
    rounds: [...run.recordings, run.current].map(encodeRound),
  };
}

/** The inputs of every round. Throws a RecordingError if a recording is damaged. */
export function decodeRun(run: Run): Input[][] {
  return run.rounds.map(decodeRound);
}

/**
 * Plays the run again from its inputs. Returns it with the result of that
 * simulation, or throws if the run is impossible or claims something else.
 */
export function verifyRun(run: Run): Run {
  if (!isRun(run)) throw new VerificationError('The run is not complete');
  if (run.simVersion !== SIM.version) {
    throw new VerificationError(`The run was played with simulation version ${run.simVersion}`);
  }
  if (isTuned()) throw new VerificationError('Runs cannot be checked while the numbers are changed');
  const result = resultOf(resimulate(getMap(run.mapId), decodeRun(run)));
  for (const key of Object.keys(result) as (keyof Result)[]) {
    if (run[key] !== result[key]) {
      throw new VerificationError(`The run claims ${key} ${run[key]}, but its inputs give ${result[key]}`);
    }
  }
  return { ...run, ...result };
}

/** Checks the shape only. Storage and files may contain anything. */
export function isRun(value: unknown): value is Run {
  if (typeof value !== 'object' || value === null) return false;
  const run = value as Record<keyof Run, unknown>;
  return typeof run.id === 'string' && run.id !== ''
    && typeof run.nick === 'string' && isValidNick(run.nick)
    && typeof run.won === 'boolean'
    && isWhole(run.members, 1, SIM.maxMembers)
    && isWhole(run.timeTicks, 1, Infinity)
    && isWhole(run.kills, 0, Infinity)
    && isWhole(run.captureTicks, 0, Infinity)
    && typeof run.mapId === 'string'
    && isWhole(run.simVersion, 1, Infinity)
    && isWhole(run.createdAt, 0, Infinity)
    && (run.source === 'player' || run.source === 'demo')
    && (run.day === undefined || isDay(run.day))
    && Array.isArray(run.rounds)
    && run.rounds.length === run.members
    && run.rounds.every((round) => round instanceof Uint8Array);
}

function isWhole(value: unknown, min: number, max: number): boolean {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

/** crypto.randomUUID is missing on plain http pages, and this is unique enough for one device. */
function newId(createdAt: number): string {
  return `${createdAt.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
