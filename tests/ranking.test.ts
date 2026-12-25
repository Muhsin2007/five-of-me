import { describe, expect, it } from 'vitest';
import { SIM } from '../src/config';
import { TOP, boardRows, compareRuns, placeAmong, playedOn, runsToShow, winsToBeat } from '../src/board/ranking';
import { describeResult } from '../src/board/text';
import type { Run } from '../src/board/types';
import { createRun, nextRound, stepRun, type RunState } from '../src/sim/run';
import type { Input } from '../src/sim/types';
import { Lcg, fire, go, guardAt, makeMap } from './helpers';

let ids = 0;

function win(members: number, timeTicks: number, parts: Partial<Run> = {}): Run {
  return {
    id: `run-${ids++}`, nick: 'YOU', won: true, members, timeTicks, kills: 0, captureTicks: SIM.captureTicks,
    mapId: 'test', simVersion: SIM.version, createdAt: 1000, source: 'player', rounds: [], ...parts,
  };
}

function loss(kills: number, captureTicks: number, parts: Partial<Run> = {}): Run {
  return win(SIM.maxMembers, SIM.roundTicks, { won: false, kills, captureTicks, ...parts });
}

function expectAbove(better: Run, worse: Run): void {
  expect(compareRuns(better, worse)).toBeLessThan(0);
  expect(compareRuns(worse, better)).toBeGreaterThan(0);
}

/** Different wins, the best one first. */
const wins = (n: number, parts: Partial<Run> = {}): Run[] =>
  Array.from({ length: n }, (_, i) => win(2, 300 + i, parts));

// In every pair the lower rules speak for the other run.
describe('ranking', () => {
  it('puts the worst win above the best loss', () => {
    expectAbove(win(5, 720, { createdAt: 2000 }), loss(5, SIM.captureTicks - 1));
  });
  it('wins: puts fewer members first, even if slower', () => {
    expectAbove(win(2, 700, { createdAt: 2000 }), win(3, 200, { kills: 5 }));
  });
  it('wins: puts the lower time first when the members are equal', () => {
    expectAbove(win(3, 400, { createdAt: 2000 }), win(3, 401, { kills: 5 }));
  });
  it('losses: puts more kills first, even with less capture', () => {
    expectAbove(loss(3, 0, { createdAt: 2000 }), loss(2, 149));
  });
  it('losses: puts more capture first when the kills are equal', () => {
    expectAbove(loss(3, 51, { createdAt: 2000 }), loss(3, 50));
  });
  it('puts the earlier of two equal wins first, whatever their kills', () => {
    expectAbove(win(3, 400, { createdAt: 1000 }), win(3, 400, { createdAt: 1001, kills: 5 }));
  });
  it('puts the earlier of two equal losses first', () => {
    expectAbove(loss(3, 50, { createdAt: 1000 }), loss(3, 50, { createdAt: 1001 }));
  });
});

describe('best numbers of a run', () => {
  /*
   * WATCHER looks to the right and does not see the spawn. SLEEPER looks away.
   * A player at LURE is seen by WATCHER, which then turns, and finds the clone
   * at the spawn next. So a later round can be worse than an earlier one.
   */
  const spawn = { x: 900, y: 623 };
  const WATCHER = { x: 800, y: 450 };
  const SLEEPER = { x: 1100, y: 750 };
  const LURE = go(1060, 600);
  const site = { x: 750, y: 623, r: 30 };
  const map = makeMap({ spawn, sites: [site], guards: [guardAt(WATCHER.x, WATCHER.y, 1), guardAt(SLEEPER.x, SLEEPER.y, 1)] });
  /** Late in the round: shoot SLEEPER, then capture for a while, but not to the end. */
  const lateWork = (tick: number): Input => {
    if (tick >= 400 && tick < 430) return fire(SLEEPER.x, SLEEPER.y);
    return tick < 600 ? go(spawn.x, spawn.y) : go(site.x, site.y);
  };

  function play(run: RunState, input: (tick: number) => Input): { kills: number; capture: number } {
    while (run.sim.outcome === 'running') stepRun(run, input(run.sim.tick));
    return { kills: run.sim.kills, capture: run.sim.capture };
  }

  it('are the maximum over the rounds, also when a later round is worse', () => {
    const run = createRun(map);
    const first = play(run, lateWork);
    expect(first.kills).toBe(1);
    expect(first.capture).toBeGreaterThan(0);
    expect(run).toMatchObject({ bestKills: 1, bestCapture: first.capture });

    nextRound(run);
    expect(run.sim).toMatchObject({ kills: 0, capture: 0 });
    expect(play(run, () => LURE)).toEqual({ kills: 0, capture: 0 });
    expect(run).toMatchObject({ bestKills: 1, bestCapture: first.capture });

    nextRound(run);
    const third = play(run, () => fire(WATCHER.x, WATCHER.y));
    expect(third).toEqual({ kills: 2, capture: first.capture });
    expect(run).toMatchObject({ bestKills: 2, bestCapture: first.capture });
  });

  it('start at 0 in a new run, also after another run', () => {
    play(createRun(map), lateWork);
    expect(createRun(map)).toMatchObject({ bestKills: 0, bestCapture: 0 });
  });
});

describe('placeAmong', () => {
  const field = wins(43);
  const own = field[6]!;

  it.each([
    ['is in the list', field],
    ['is not in the list yet', field.filter((run) => run !== own)],
    ['is in the list as a copy', field.map((run) => ({ ...run }))],
  ])('gives #7 of 43 when the run %s', (_, others) => {
    expect(placeAmong(own, others)).toEqual({ place: 7, of: 43 });
  });
  it('never counts demo runs', () => {
    expect(placeAmong(own, [...field, win(1, 100, { source: 'demo' }), loss(0, 0, { source: 'demo' })]))
      .toEqual({ place: 7, of: 43 });
  });
  it('gives #1 of 1 to the first run', () => {
    expect(placeAmong(own, [])).toEqual({ place: 1, of: 1 });
  });
  it('puts a new run below an equal one that was there first', () => {
    expect(placeAmong(win(3, 400, { createdAt: 2000 }), [win(3, 400)])).toEqual({ place: 2, of: 2 });
  });
});

describe('playedOn', () => {
  const at = (...local: [number, number, number, number, number, number, number]): number => new Date(...local).getTime();
  const day = at(2026, 11, 23, 15, 0, 0, 0);

  it.each([
    ['takes the first moment of the day', at(2026, 11, 23, 0, 0, 0, 0), true],
    ['takes the last moment of the day', at(2026, 11, 23, 23, 59, 59, 999), true],
    ['leaves out the last moment of the day before', at(2026, 11, 22, 23, 59, 59, 999), false],
    ['leaves out the first moment of the next day', at(2026, 11, 24, 0, 0, 0, 0), false],
    ['leaves out the same day of another month', at(2026, 10, 23, 15, 0, 0, 0), false],
    ['leaves out the same day of another year', at(2025, 11, 23, 15, 0, 0, 0), false],
  ])('%s', (_, createdAt, expected) => {
    const run = win(1, 500, { createdAt });
    expect(playedOn([run], day)).toEqual(expected ? [run] : []);
  });
  it('leaves demo runs out', () => {
    expect(playedOn([win(1, 500, { createdAt: day, source: 'demo' })], day)).toEqual([]);
  });
});

describe('the champion and the run behind the menu', () => {
  const day = new Date(2026, 11, 23, 15).getTime();
  const demoWin = win(1, 300, { source: 'demo', createdAt: day });
  const demoLoss = loss(4, 100, { source: 'demo', createdAt: day });
  const slow = win(4, 700, { createdAt: day });
  const fast = win(2, 600, { createdAt: day });
  const old = win(1, 400, { createdAt: new Date(2026, 11, 22, 15).getTime() });
  const lost = loss(3, 0, { createdAt: day });
  const all = [demoLoss, lost, slow, demoWin, old, fast];

  it('beats every player before any demo run, and never a lost run', () => {
    expect(winsToBeat(all)).toEqual([old, fast, slow, demoWin]);
    expect(winsToBeat([lost, demoLoss])).toEqual([]);
  });
  it('shows the best run of the day first, also a lost one, then the demo runs', () => {
    expect(runsToShow(all, day)).toEqual([fast, slow, lost, demoWin, demoLoss]);
    expect(runsToShow([old, demoWin], day)).toEqual([demoWin]);
  });
});

describe('boardRows', () => {
  const demos = wins(5, { source: 'demo', members: 1 });

  it('shows the ten best in order, whatever the order of the list', () => {
    const runs = wins(13);
    const mixed = [...runs].reverse();
    const { top } = boardRows(mixed, null);
    expect(TOP).toBe(10);
    expect(top).toEqual(runs.slice(0, 10).map((run, i) => ({ run, place: i + 1 })));
    expect(mixed).toEqual([...runs].reverse());
  });
  it.each([[1, null], [10, null], [11, 11], [13, 13]])('own run at #%i: extra row %s', (place, expected) => {
    const runs = wins(13);
    const { own } = boardRows(runs, runs[place - 1]!.id);
    expect(own).toEqual(expected === null ? null : { run: runs[place - 1], place: expected });
  });
  it('has no extra row without a run of the player on the board', () => {
    expect(boardRows(wins(13), null).own).toBeNull();
    expect(boardRows(wins(13), 'unknown').own).toBeNull();
  });
  it('shows demo runs without a place on an empty board', () => {
    expect(boardRows(demos, null).top.map((row) => row.place)).toEqual([null, null, null, null, null]);
  });
  it.each([[8, 2], [9, 1], [10, 0], [12, 0]])('keeps %i players when better demo runs exist, and adds %i demos', (n, free) => {
    const players = wins(n);
    const { top } = boardRows([...demos, ...players], null);
    expect(top).toHaveLength(10);
    expect(top.filter((row) => row.run.source === 'demo').map((row) => row.place)).toEqual(Array(free).fill(null));
    expect(top.filter((row) => row.run.source === 'player'))
      .toEqual(players.slice(0, 10).map((run, i) => ({ run, place: i + 1 })));
  });
  it('agrees with placeAmong for random results', () => {
    const rng = new Lcg(5);
    const runs = Array.from({ length: 60 }, (_, i) => {
      const parts = { createdAt: i, source: rng.int(5) ? 'player' : 'demo' } as const;
      return rng.int(2) ? win(rng.between(1, 3), rng.between(400, 403), parts) : loss(rng.int(3), rng.int(3), parts);
    });
    for (const run of runs.filter((r) => r.source === 'player')) {
      const { top, own } = boardRows(runs, run.id);
      const row = own ?? top.find((r) => r.run === run)!;
      expect(row.place).toBe(placeAmong(run, runs).place);
    }
  });
});

it.each([
  [win(3, 505), '3 of me, 8.42 s'], [win(1, 720), '1 of me, 12.00 s'],
  [loss(2, 149), 'Lost, 2 of 5 guards, 99% captured'], [loss(0, 0), 'Lost, 0 of 5 guards, 0% captured'],
])('describes a result in words: %#', (run, text) => {
  expect(describeResult(run, 5)).toBe(text);
});
