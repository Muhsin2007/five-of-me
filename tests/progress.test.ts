import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Result } from '../src/board/types';
import { isBoothMode, setBoothMode } from '../src/booth/boothMode';
import { SIM } from '../src/config';
import { MAPS, getMap } from '../src/maps';
import {
  NO_PROGRESS, PROGRESS_KEY, currentLevel, isUnlocked, levelAfter, loadProgress, repairProgress, saveProgress, toIntroduce,
  withMet, withResult, withWin, type Progress, type ProgressStorage,
} from '../src/progress/progress';

const IDS = MAPS.map((map) => map.id);
const WIN: Result = { won: true, members: 3, timeTicks: 500, kills: 2, captureTicks: 150 };
const LOSS: Result = { won: false, members: 5, timeTicks: 720, kills: 1, captureTicks: 40 };
const SOME: Progress = {
  won: 4, met: ['shield'], best: { 'first-steps': WIN, crossfire: LOSS }, own: { 'first-steps': 'run-1' }, titles: { 'first-steps': ['lone-wolf'] },
};

/** A storage in memory, optionally with something in it. */
function memory(stored?: string): ProgressStorage {
  const items = new Map<string, string>(stored === undefined ? [] : [[PROGRESS_KEY, stored]]);
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value); } };
}

const broken: ProgressStorage = {
  getItem: () => { throw new Error('Access denied'); },
  setItem: () => { throw new Error('Quota exceeded'); },
};

/** What is stored for SOME, with some fields replaced. */
const stored = (changes: object = {}): object => ({ ...SOME, version: SIM.version, ...changes });

afterEach(() => vi.unstubAllGlobals());

describe('unlocking', () => {
  it('starts with the first level only', () => {
    expect(IDS.filter((id) => isUnlocked(NO_PROGRESS, id))).toEqual(['first-steps']);
    expect(currentLevel(NO_PROGRESS).id).toBe('first-steps');
  });

  it('opens one level per win, up to the last one', () => {
    let progress = NO_PROGRESS;
    IDS.forEach((id, i) => {
      expect(currentLevel(progress).id).toBe(id);
      progress = withWin(progress, id);
      expect(progress.won).toBe(i + 1);
      expect(IDS.filter((other) => isUnlocked(progress, other))).toEqual(IDS.slice(0, i + 2));
    });
    // With everything won, Play starts the finale.
    expect(currentLevel(progress).id).toBe(IDS.at(-1));
  });

  it('changes nothing for a win on an old, a locked or an unknown level', () => {
    expect(withWin(SOME, 'first-steps').won).toBe(4);
    expect(withWin(SOME, IDS[5]!)).toBe(SOME);
    expect(withWin(SOME, 'a map that is gone')).toBe(SOME);
    expect(isUnlocked({ ...SOME, won: 9 }, 'a map that is gone')).toBe(false);
  });

  it('knows the level after each one', () => {
    expect(IDS.map((id) => levelAfter(id)?.id ?? null)).toEqual([...IDS.slice(1), null]);
  });
});

describe('the best result', () => {
  it('is replaced only by a better one', () => {
    const lost = withResult(NO_PROGRESS, 'crossfire', LOSS);
    expect(lost.best).toEqual({ crossfire: LOSS });
    expect(withResult(lost, 'crossfire', LOSS)).toBe(lost);
    expect(withResult(lost, 'crossfire', { ...LOSS, kills: 0 })).toBe(lost);
    const won = withResult(lost, 'crossfire', WIN);
    expect(won.best).toEqual({ crossfire: WIN });
    expect(withResult(won, 'crossfire', { ...WIN, members: 4, timeTicks: 200 })).toBe(won);
    expect(withResult(won, 'crossfire', { ...WIN, members: 2, timeTicks: 700 }).best.crossfire!.members).toBe(2);
  });

  it('keeps nothing of a run but its result, and opens no level', () => {
    const run = { ...WIN, nick: 'FAN', rounds: [new Uint8Array(9)] };
    expect(withResult(NO_PROGRESS, 'timing', run)).toEqual({ ...NO_PROGRESS, best: { timing: WIN } });
  });
});

describe('introducing enemies', () => {
  const kinds = (progress: Progress): (string | null)[] => IDS.map((id) => toIntroduce(progress, getMap(id)));

  it('happens on the first level with a new kind, never for the Sentry', () => {
    expect(kinds(NO_PROGRESS)).toEqual([null, null, null, 'shield', null, 'sniper', 'scout', null, null]);
  });

  it('happens once', () => {
    const met = withMet(withMet(NO_PROGRESS, 'shield'), 'scout');
    expect(kinds(met)).toEqual([null, null, null, null, null, 'sniper', null, null, null]);
    expect(withMet(met, 'shield')).toBe(met);
  });
});

describe('loading and saving', () => {
  it('brings back what was saved', () => {
    const storage = memory();
    expect(saveProgress(storage, SOME)).toBe(true);
    expect(loadProgress(storage)).toEqual(SOME);
  });

  it.each([['no storage', null], ['an empty one', memory()], ['invalid JSON', memory('{"won":')], ['a blocked one', broken]])(
    'starts from the beginning with %s', (_name, storage) => {
      expect(loadProgress(storage)).toEqual(NO_PROGRESS);
    });

  it('reports when nothing can be kept', () => {
    expect(saveProgress(null, SOME)).toBe(false);
    expect(saveProgress(broken, SOME)).toBe(false);
  });
});

describe('repairing', () => {
  it('leaves good data alone', () => {
    expect(repairProgress(stored())).toEqual(SOME);
  });

  it.each([null, undefined, 5, 'text', true, [], [4]])('turns %s into no progress', (value) => {
    expect(repairProgress(value)).toEqual(NO_PROGRESS);
  });

  it.each([-1, 2.5, NaN, Infinity, '4', null, undefined, {}])('starts at level 1 for %s wins, and keeps the rest', (won) => {
    expect(repairProgress(stored({ won }))).toEqual({ ...SOME, won: 0 });
  });

  it('knows no more than nine wins', () => {
    expect(repairProgress(stored({ won: 400 })).won).toBe(9);
  });

  it('drops unknown and repeated enemies', () => {
    expect(repairProgress(stored({ met: ['scout', 'dragon', 3, null, 'scout', 'shield'] })).met).toEqual(['shield', 'scout']);
    expect(repairProgress(stored({ met: 'shield' })).met).toEqual([]);
  });

  it.each([
    ['no object', 7], ['a missing field', { won: true }], ['a win as a number', { ...WIN, won: 1 }],
    ['no members', { ...WIN, members: 0 }], ['six members', { ...WIN, members: 6 }], ['a negative time', { ...WIN, timeTicks: -5 }],
    ['a time beyond the round', { ...WIN, timeTicks: 721 }], ['more kills than guards', { ...WIN, kills: 9 }],
    ['too much captured', { ...WIN, captureTicks: 151 }], ['half a tick', { ...WIN, timeTicks: 3.5 }],
  ])('drops a result with %s only', (_name, result) => {
    expect(repairProgress(stored({ best: { crossfire: LOSS, timing: result } })).best).toEqual({ crossfire: LOSS });
  });

  it('drops results on maps that are gone, and extra fields', () => {
    const best = { castle: WIN, timing: { ...WIN, nick: 'FAN' } };
    expect(repairProgress(stored({ best })).best).toEqual({ timing: WIN });
  });

  it('forgets results of other rules, but not the levels won', () => {
    expect(repairProgress(stored({ version: SIM.version - 1 }))).toEqual({ ...SOME, best: {}, own: {} });
  });

  it('keeps only titles that the level offers, and ids that are texts', () => {
    const titles = { alarm: ['ghost', 'pacifist', 'king', 3], castle: ['ghost'], timing: 'ghost', 'long-shot': [] };
    expect(repairProgress(stored({ titles })).titles).toEqual({ alarm: ['ghost'] });
    expect(repairProgress(stored({ own: { timing: 4, alarm: '', castle: 'x', crossfire: 'run-9' } })).own).toEqual({ crossfire: 'run-9' });
  });

  it('reads progress from before races and titles', () => {
    const { own: _own, titles: _titles, ...old } = stored() as Progress;
    expect(repairProgress(old)).toEqual({ ...SOME, own: {}, titles: {} });
  });
});

describe('booth mode', () => {
  it('is off by default and is kept', () => {
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => { items.set(key, value); },
    });
    expect(isBoothMode()).toBe(false);
    expect(setBoothMode(true)).toBe(true);
    expect(isBoothMode()).toBe(true);
    expect(setBoothMode(false)).toBe(true);
    expect(isBoothMode()).toBe(false);
  });

  it('is off without storage', () => {
    const blocked = (): never => { throw new Error('Blocked'); };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(isBoothMode()).toBe(false);
    expect(setBoothMode(true)).toBe(false);
  });
});
