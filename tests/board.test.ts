import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { Board } from '../src/board/Board';
import { loadDemoRuns } from '../src/board/demos';
import { recordRun } from '../src/board/record';
import type { RunStorage } from '../src/board/storage';
import type { Run } from '../src/board/types';
import { SIM } from '../src/config';
import { MAPS } from '../src/maps';
import { ScriptedRun } from './helpers';

const MAP = MAPS[0]!;
const [A, B, C] = [2, 4, 8].map((seed): Run =>
  recordRun(new ScriptedRun(MAP, seed).finish().run, { id: `seed-${seed}`, nick: 'ACE', createdAt: seed, source: 'player' }),
) as [Run, Run, Run];

/** Storage in memory. It answers later, like the real one. All items belong to the first map. */
class FakeStorage implements RunStorage {
  readonly saved: Run[] = [];
  readonly removed: string[] = [];
  readonly asked: [string, number][] = [];
  constructor(private readonly items: unknown[] = []) {}

  async load(mapId: string, simVersion: number): Promise<unknown[]> {
    this.asked.push([mapId, simVersion]);
    return mapId === MAP.id ? this.items : [];
  }
  async save(run: Run): Promise<void> {
    this.saved.push(run);
  }
  async remove(ids: readonly string[]): Promise<void> {
    this.removed.push(...ids);
  }
}

const open = (storage: RunStorage) => async (): Promise<RunStorage> => storage;
const broken = async (): Promise<never> => { throw new Error('No storage today'); };
const idsOf = (runs: Run[]): string[] => runs.map((run) => run.id).sort();
/** Everything on the board, whatever the map. */
const ids = (board: Board): string[] => idsOf(MAPS.flatMap((map) => board.runs(map.id)));

let warn: MockInstance<typeof console.warn>;
let expectedWarnings: number;
beforeEach(() => {
  expectedWarnings = 0;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  const { length } = warn.mock.calls;
  warn.mockRestore();
  expect(length, 'number of warnings').toBe(expectedWarnings);
});

describe('a board with working storage', () => {
  it('shows a new run at once and saves it', async () => {
    const storage = new FakeStorage();
    const board = new Board(open(storage), []);
    const { run, stored } = board.add(A);
    expect(run).toEqual(A);
    expect(board.runs(MAP.id)).toEqual([A]);
    await stored;
    expect(storage.saved).toEqual([A]);
    expect(board.persistent).toBe(true);
  });

  it('shows the stored runs once it is ready, together with new ones', async () => {
    const storage = new FakeStorage([A, B]);
    const board = new Board(open(storage), []);
    board.add(C);
    await board.ready;
    expect(ids(board)).toEqual(idsOf([A, B, C]));
    expect(storage.asked).toEqual(MAPS.map((map) => [map.id, SIM.version]));
  });

  it('does not add the same id twice', async () => {
    const storage = new FakeStorage([B]);
    const board = new Board(open(storage), []);
    await board.add(A).stored;
    expect(() => board.add(A)).toThrow();
    expect(() => board.add({ ...C, id: B.id }), 'an id from storage').toThrow();
    expect(ids(board)).toEqual(idsOf([A, B]));
    expect(storage.saved).toEqual([A]);
  });

  it('shows a run once if it is added before the same run has been read', async () => {
    const board = new Board(open(new FakeStorage([A])), []);
    board.add(A);
    await board.ready;
    expect(ids(board)).toEqual([A.id]);
  });

  it.each<[string, Partial<Run>]>([
    ['a tampered result', { kills: A.kills + 1 }],
    ['a missing round', { rounds: A.rounds.slice(0, -1), members: A.members - 1 }],
    ['another simulation version', { simVersion: SIM.version + 1 }],
    ['a blocked nick', { nick: 'ASS' }],
    ['a blocked nick with digits', { nick: 'A55' }],
    ['a nick in small letters', { nick: 'ace' }],
    ['a long nick with a blocked word inside', { nick: 'XXSUPERSH1TXX' }],
    ['a nick with a space', { nick: 'ACE S' }],
    ['no nick', { nick: '' }],
  ])('neither lists nor saves a run with %s', async (_, change) => {
    const storage = new FakeStorage();
    const board = new Board(open(storage), []);
    expect(() => board.add({ ...A, ...change })).toThrow();
    expect(board.runs(MAP.id)).toEqual([]);
    // The honest run is still welcome, and it is the only one that gets saved.
    await board.add(A).stored;
    expect(storage.saved).toEqual([A]);
  });

  it('ignores malformed stored items and keeps the good ones', async () => {
    const bad: unknown[] = [
      null, undefined, 42, 'run', [], {}, { ...A, id: '' }, { ...A, nick: 'ace' }, { ...A, won: 'yes' }, { ...A, kills: NaN },
      { ...A, members: 6 }, { ...A, timeTicks: -1 }, { ...A, createdAt: '2026' }, { ...A, source: 'admin' }, { ...A, mapId: 7 },
      { ...A, rounds: undefined }, { ...A, rounds: A.rounds.map(() => 'text') }, { ...A, rounds: [] },
    ];
    const board = new Board(open(new FakeStorage([...bad, B])), []);
    await board.ready;
    expect(board.runs(MAP.id)).toEqual([B]);
    expect(board.persistent).toBe(true);
  });

  it('keeps the maps apart', async () => {
    const elsewhere = { ...B, mapId: 'elsewhere' };
    const board = new Board(open(new FakeStorage([A])), [elsewhere]);
    await board.ready;
    expect(board.runs(MAP.id)).toEqual([A]);
    expect(board.runs('elsewhere')).toEqual([elsewhere]);
    expect(board.runs('nowhere')).toEqual([]);
  });
});

describe('deleting runs', () => {
  it('takes them off the board and out of storage, and keeps the others', async () => {
    const storage = new FakeStorage([A, B]);
    const board = new Board(open(storage), []);
    await board.ready;
    const { revision } = board;
    const done = board.remove([A.id]);
    expect(ids(board)).toEqual([B.id]);
    expect(board.played).toEqual([B]);
    expect(board.revision).toBeGreaterThan(revision);
    await done;
    expect(storage.removed).toEqual([A.id]);
  });

  it('does not bring a run back that storage delivers after it was deleted', async () => {
    const storage = new FakeStorage([A, B]);
    const board = new Board(open(storage), []);
    await board.remove([A.id]);
    await board.ready;
    expect(ids(board)).toEqual([B.id]);
  });

  it('deletes a new run only after it has been saved, so that it cannot stay behind', async () => {
    const order: string[] = [];
    const storage: RunStorage = {
      load: async () => [],
      save: async () => { await Promise.resolve(); order.push('save'); },
      remove: async () => { order.push('remove'); },
    };
    const board = new Board(open(storage), []);
    board.add(A);
    await board.remove([A.id]);
    expect(order).toEqual(['save', 'remove']);
    expect(ids(board)).toEqual([]);
  });

  it('never deletes a demo run', async () => {
    const demo = { ...B, source: 'demo' as const };
    const board = new Board(open(new FakeStorage([A])), [demo]);
    await board.ready;
    await board.remove([A.id, demo.id]);
    expect(ids(board)).toEqual([demo.id]);
    expect(board.played).toEqual([]);
  });

  it('works in memory without storage', async () => {
    expectedWarnings = 1;
    const board = new Board(broken, []);
    board.add(A);
    await expect(board.remove([A.id])).resolves.toBeUndefined();
    expect(ids(board)).toEqual([]);
  });
});

describe('a board without storage', () => {
  it('works in memory when there is no IndexedDB', async () => {
    expect(globalThis.indexedDB).toBeUndefined();
    expectedWarnings = 1;
    const board = new Board();
    await board.ready;
    expect(board.persistent).toBe(false);
    await board.add(A).stored;
    expect(ids(board)).toEqual(idsOf([A, ...loadDemoRuns()]));
  });

  it.each<[string, () => Promise<RunStorage>]>([
    ['open fails', broken],
    ['open throws at once', () => { throw new Error('Not a promise'); }],
    ['load fails', open({ load: broken, save: async () => {}, remove: async () => {} })],
  ])('works in memory when %s', async (_, failing) => {
    expectedWarnings = 1;
    const board = new Board(failing, []);
    const early = board.add(A);
    await expect(board.ready).resolves.toBeUndefined();
    await expect(early.stored).resolves.toBeUndefined();
    await expect(board.add(B).stored).resolves.toBeUndefined();
    expect(board.persistent).toBe(false);
    expect(ids(board)).toEqual(idsOf([A, B]));
  });
});

describe('storage that is slow or loses its connection', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const SLOW_MS = 3000;

  /** Opens one storage the first time, and the other one from then on. */
  const inTurn = (first: () => Promise<RunStorage>, then: () => Promise<RunStorage>) =>
    vi.fn(then).mockImplementationOnce(first);

  it.each(['open', 'load'])('catches up when "%s" answers late', async (slowPart) => {
    expectedWarnings = 1;
    const storage = new FakeStorage([B]);
    let answer = (): void => {};
    const wait = new Promise<void>((resolve) => { answer = resolve; });
    const board = new Board(async () => {
      if (slowPart === 'open') await wait;
      return { load: (...board) => wait.then(() => storage.load(...board)), save: (run) => storage.save(run), remove: (ids) => storage.remove(ids) };
    }, []);
    const { revision } = board;
    const before = board.add(A);
    await vi.advanceTimersByTimeAsync(SLOW_MS - 1);
    expect(board.persistent).toBe(true);
    expect(warn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(board.persistent).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
    const after = board.add(C);
    await vi.advanceTimersByTimeAsync(20 * SLOW_MS);
    expect(ids(board)).toEqual(idsOf([A, C]));
    expect(board.revision).toBe(revision);

    answer();
    await Promise.all([before.stored, after.stored]);
    expect(board.persistent).toBe(true);
    expect(board.revision).toBeGreaterThan(revision);
    expect(ids(board)).toEqual(idsOf([A, B, C]));
    expect(idsOf(storage.saved)).toEqual(idsOf([A, C]));
  });

  it.each<[string, () => Promise<RunStorage>, number]>([
    ['works', open(new FakeStorage()), 0], ['fails', broken, 1],
  ])('says nothing more after 3 s when storage %s at once', async (_, opening, warnings) => {
    expectedWarnings = warnings;
    const board = new Board(opening, []);
    await board.ready;
    await vi.advanceTimersByTimeAsync(2 * SLOW_MS);
    expect(board.persistent).toBe(warnings === 0);
  });

  it('works in memory when storage never answers, and is never ready', async () => {
    expectedWarnings = 1;
    const board = new Board(() => new Promise(() => {}), []);
    const settled = vi.fn();
    void board.ready.then(settled, settled);
    board.add(A);
    expect(board.runs(MAP.id)).toEqual([A]);
    await vi.advanceTimersByTimeAsync(100 * SLOW_MS);
    expect(board.persistent).toBe(false);
    board.add(B);
    expect(ids(board)).toEqual(idsOf([A, B]));
    expect(settled).not.toHaveBeenCalled();
  });

  it('opens storage once more when a save fails, and goes on with the new connection', async () => {
    const second = new FakeStorage();
    const opening = inTurn(open({ load: async (mapId) => (mapId === C.mapId ? [C] : []), save: broken, remove: broken }), open(second));
    const board = new Board(opening, []);
    await board.add(A).stored;
    await board.add(B).stored;
    expect(opening).toHaveBeenCalledTimes(2);
    expect(second.saved).toEqual([A, B]);
    expect(board.persistent).toBe(true);
    expect(ids(board)).toEqual(idsOf([A, B, C]));
  });

  it.each<[string, () => Promise<RunStorage>]>([
    ['opening', broken], ['saving', open({ load: async () => [], save: broken, remove: broken })],
  ])('gives up, but keeps every run, when %s fails the second time', async (_, again) => {
    expectedWarnings = 1;
    const opening = inTurn(open({ load: async (mapId) => (mapId === C.mapId ? [C] : []), save: broken, remove: broken }), again);
    const board = new Board(opening, []);
    await board.ready;
    expect(board.persistent).toBe(true);
    await expect(board.add(A).stored).resolves.toBeUndefined();
    expect(opening).toHaveBeenCalledTimes(2);
    expect(board.persistent).toBe(false);
    await expect(board.add(B).stored).resolves.toBeUndefined();
    expect(ids(board)).toEqual(idsOf([A, B, C]));
  });
});

it('has the demo runs from the start', async () => {
  const board = new Board(open(new FakeStorage()));
  await board.ready;
  expect(ids(board)).toEqual(idsOf(loadDemoRuns()));
});

describe('a retry shared by several runs', () => {
  const failing: RunStorage = { load: async () => [], save: broken, remove: broken };

  it('opens storage once more, not once per run, and warns once', async () => {
    expectedWarnings = 1;
    const opened = vi.fn(async () => failing);
    const board = new Board(opened, []);
    await Promise.all([board.add(A).stored, board.add(B).stored]);
    expect(opened).toHaveBeenCalledTimes(2);
    expect(board.persistent).toBe(false);
    expect(ids(board)).toEqual(idsOf([A, B]));
  });

  it('tells the player when the second opening hangs, and recovers when it answers', async () => {
    vi.useFakeTimers();
    try {
      expectedWarnings = 1;
      const working = new FakeStorage();
      let answer!: (storage: RunStorage) => void;
      const opened = vi.fn<() => Promise<RunStorage>>()
        .mockResolvedValueOnce(failing)
        .mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
      const board = new Board(opened, []);
      const saves = [board.add(A).stored, board.add(B).stored];
      await vi.advanceTimersByTimeAsync(3000);
      expect(board.persistent).toBe(false);
      answer(working);
      await Promise.all(saves);
      expect(board.persistent).toBe(true);
      expect(working.saved).toEqual([A, B]);
    } finally {
      vi.useRealTimers();
    }
  });
});
