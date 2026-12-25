import { SIM } from '../config';
import { compareRuns } from '../board/ranking';
import type { Result } from '../board/types';
import type { GuardKind, MapData } from '../maps/types';
import { MAPS } from '../maps';
import { KINDS, kindOf } from '../sim/kinds';
import { TITLES, titlesFor, type TitleId } from '../goals/titles';

/** How far this device has got in the Challenge, and what it has seen. Leaderboards are kept elsewhere. */
export interface Progress {
  /** Levels won in a row from the first one, 0 to 9. The next one is open. */
  readonly won: number;
  /** Kinds of enemies that have been introduced. */
  readonly met: readonly GuardKind[];
  /** The best result on each level, by the id of its map. */
  readonly best: Readonly<Record<string, Result>>;
  /** The id of the run behind the best result, if it is a win. The run may be gone: see ownBest. */
  readonly own: Readonly<Record<string, string>>;
  /** The titles earned on each level. */
  readonly titles: Readonly<Record<string, readonly TitleId[]>>;
}

/** The part of localStorage that is needed. */
export interface ProgressStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const PROGRESS_KEY = 'five-of-me.progress';
export const NO_PROGRESS: Progress = { won: 0, met: [], best: {}, own: {}, titles: {} };

/** The level that Play starts: the first one that is not won, or the last one of all. */
export function currentLevel({ won }: Progress): MapData {
  return MAPS[Math.min(won, MAPS.length - 1)]!;
}

/** Whether a level may be played in the Challenge. The level screen knows no locks. */
export function isUnlocked({ won }: Progress, mapId: string): boolean {
  const index = indexOf(mapId);
  return index >= 0 && index <= won;
}

/** How many levels were won at any time, in the Challenge or from the level screen. */
export function countWon({ won, best }: Progress): number {
  return MAPS.filter(({ id }, i) => i < won || best[id]?.won).length;
}

/** The level after this one, or null after the last. */
export function levelAfter(mapId: string): MapData | null {
  return MAPS[indexOf(mapId) + 1] ?? null;
}

/** A win in the Challenge opens the next level. A win on a locked level does not count. */
export function withWin(progress: Progress, mapId: string): Progress {
  if (!isUnlocked(progress, mapId)) return progress;
  return { ...progress, won: Math.max(progress.won, indexOf(mapId) + 1) };
}

/** Keeps the result if it is the best one on its level. `id` belongs to the run, so that it can be raced later. */
export function withResult(progress: Progress, mapId: string, result: Result, id?: string): Progress {
  const old = progress.best[mapId];
  if (old && compareRuns({ ...old, createdAt: 0 }, { ...result, createdAt: 0 }) <= 0) return progress;
  const { won, members, timeTicks, kills, captureTicks } = result;
  const own = Object.fromEntries(Object.entries(progress.own).filter(([other]) => other !== mapId));
  if (won && id !== undefined) own[mapId] = id;
  return { ...progress, own, best: { ...progress.best, [mapId]: { won, members, timeTicks, kills, captureTicks } } };
}

/** Adds titles that were not earned on this level before. */
export function withTitles(progress: Progress, mapId: string, earned: readonly TitleId[]): Progress {
  const old = progress.titles[mapId] ?? [];
  if (earned.every((id) => old.includes(id))) return progress;
  const all = TITLES.map(({ id }) => id).filter((id) => old.includes(id) || earned.includes(id));
  return { ...progress, titles: { ...progress.titles, [mapId]: all } };
}

export function withMet(progress: Progress, kind: GuardKind): Progress {
  return progress.met.includes(kind) ? progress : { ...progress, met: [...progress.met, kind] };
}

/** The kind of enemy to introduce before the first round on this map, or null. Sentries need no words. */
export function toIntroduce({ met }: Progress, map: MapData): GuardKind | null {
  return KINDS.find((kind) => kind !== 'sentry' && !met.includes(kind) && firstMapWith(kind) === map) ?? null;
}

/** Keeps everything that makes sense and replaces the rest. */
export function repairProgress(value: unknown): Progress {
  if (!isRecord(value)) return NO_PROGRESS;
  const { won, met, best, own, titles, version } = value;
  const current = version === SIM.version;
  return {
    won: isCount(won, Infinity) ? Math.min(won, MAPS.length) : 0,
    met: Array.isArray(met) ? KINDS.filter((kind) => met.includes(kind)) : [],
    // Results of other rules cannot be compared with new ones, just as on the leaderboards.
    best: current && isRecord(best) ? repairBest(best) : {},
    own: current && isRecord(own) ? repairOwn(own) : {},
    titles: isRecord(titles) ? repairTitles(titles) : {},
  };
}

/** Never throws. Whatever cannot be read counts as not played yet. */
export function loadProgress(storage: ProgressStorage | null): Progress {
  try {
    return repairProgress(JSON.parse(storage?.getItem(PROGRESS_KEY) ?? 'null'));
  } catch {
    return NO_PROGRESS;
  }
}

/** Never throws. Returns false if the progress could not be kept. */
export function saveProgress(storage: ProgressStorage | null, progress: Progress): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify({ ...progress, version: SIM.version }));
    return true;
  } catch {
    return false;
  }
}

function indexOf(mapId: string): number {
  return MAPS.findIndex((map) => map.id === mapId);
}

function firstMapWith(kind: GuardKind): MapData | undefined {
  return MAPS.find((map) => map.guards.some((guard) => kindOf(guard) === kind));
}

function repairBest(best: Record<string, unknown>): Record<string, Result> {
  const repaired: Record<string, Result> = {};
  for (const map of MAPS) {
    const result = best[map.id];
    if (isResult(result, map)) {
      const { won, members, timeTicks, kills, captureTicks } = result;
      repaired[map.id] = { won, members, timeTicks, kills, captureTicks };
    }
  }
  return repaired;
}

function repairOwn(own: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(MAPS.flatMap(({ id }) => {
    const run = own[id];
    return typeof run === 'string' && run !== '' ? [[id, run]] : [];
  }));
}

/** Titles were earned, whatever the rules are now. */
function repairTitles(titles: Record<string, unknown>): Record<string, TitleId[]> {
  return Object.fromEntries(MAPS.flatMap((map) => {
    const earned = titles[map.id];
    const known = Array.isArray(earned) ? titlesFor(map).map(({ id }) => id).filter((id) => earned.includes(id)) : [];
    return known.length > 0 ? [[map.id, known]] : [];
  }));
}

function isResult(value: unknown, map: MapData): value is Result {
  if (!isRecord(value) || typeof value.won !== 'boolean') return false;
  return isCount(value.members, SIM.maxMembers) && value.members > 0
    && isCount(value.timeTicks, SIM.roundTicks) && value.timeTicks > 0
    && isCount(value.kills, map.guards.length) && isCount(value.captureTicks, SIM.captureTicks);
}

function isCount(value: unknown, most: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= most;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
