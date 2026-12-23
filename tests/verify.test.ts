import { describe, expect, it } from 'vitest';
import { SIM } from '../src/config';
import { loadDemoRuns, packRun, unpackRun, type PackedRun } from '../src/board/demos';
import { isBlockedNick, isValidNick } from '../src/board/nick';
import { VerificationError, decodeRun, recordRun, resultOf, verifyRun } from '../src/board/record';
import type { Run } from '../src/board/types';
import { MAPS, getMap } from '../src/maps';
import { RecordingError, encodeRound } from '../src/replay/encoding';
import { openLastRound, resimulate } from '../src/replay/resimulate';
import { createRun, isLiveAlive, nextRound, stepRun } from '../src/sim/run';
import type { Input } from '../src/sim/types';
import { ScriptedRun, go, guardAt, makeMap } from './helpers';
import winningRuns from './winning-runs.json';

const MAP = getMap('three-lanes');
const RUNS = Array.from({ length: 20 }, (_, i) => {
  const { run } = new ScriptedRun(MAP, i + 1).finish();
  return recordRun(run, { id: `seed-${i + 1}`, nick: 'ACE', createdAt: 1000 + i, source: 'player' });
});
const WON = RUNS.filter((run) => run.won);
const LOST = RUNS.filter((run) => !run.won);
/** One run of each kind, for the tests that change a single thing. */
const SAMPLES: [string, Run][] = [
  ['won run', WON.find((run) => run.members > 1 && run.members < SIM.maxMembers)!],
  ['lost run', LOST.find((run) => run.kills > 0 && run.captureTicks > 0)!],
];

/** The run with other inputs. The number of members follows, so that the shape stays right. */
function withRounds(run: Run, change: (rounds: Input[][]) => Input[][]): Run {
  const rounds = change(decodeRun(run)).map(encodeRound);
  return { ...run, rounds, members: rounds.length };
}

/** A copy of a list with one item replaced. */
function put<T>(list: readonly T[], at: number, item: T): T[] {
  return list.map((old, i) => (i === at ? item : old));
}

function expectRejected(run: Run, why = ''): void {
  expect(() => verifyRun(run), why).toThrow();
}

describe('genuine runs', () => {
  it('include wins with several team sizes, and losses', () => {
    expect(new Set(WON.map((run) => run.members)).size).toBeGreaterThan(2);
    expect(LOST.length).toBeGreaterThan(2);
    for (const [name, run] of SAMPLES) expect(run, name).toBeDefined();
  });

  it.each(RUNS.map((run) => [run.id, run] as const))('%s passes and keeps its result', (_, run) => {
    expect(verifyRun(run)).toEqual(run);
  });

  it('are recorded with the numbers of the simulation', () => {
    for (let seed = 1; seed <= RUNS.length; seed++) {
      const scripted = new ScriptedRun(MAP, seed);
      const best = { kills: 0, captureTicks: 0 };
      while (scripted.advance()) {
        best.kills = Math.max(best.kills, scripted.run.sim.kills);
        best.captureTicks = Math.max(best.captureTicks, scripted.run.sim.capture);
      }
      const { sim } = scripted.run;
      const won = sim.outcome === 'won';
      expect(RUNS[seed - 1], `seed ${seed}`).toMatchObject({
        ...best, won, members: sim.members.length, timeTicks: won ? sim.tick : 720,
        mapId: MAP.id, simVersion: SIM.version,
      });
    }
  });

  it('are not changed by the check', () => {
    const [, run] = SAMPLES[0]!;
    const copy = structuredClone(run);
    verifyRun(run);
    expect(run).toEqual(copy);
  });

  it('get the nick YOU and their own id by default', () => {
    const { run } = new ScriptedRun(MAP, 2).finish();
    const a = recordRun(run, { createdAt: 5, source: 'player' });
    const b = recordRun(run, { createdAt: 5, source: 'player' });
    expect(a.nick).toBe('YOU');
    expect(a.id).not.toBe(b.id);
  });

  it('cannot be recorded before they are over', () => {
    expect(() => recordRun(createRun(MAP), { createdAt: 5, source: 'player' })).toThrow();
  });
});

it('a run that a clone wins after the death of the live player comes back the same', () => {
  const site = { x: 300, y: 450, r: 60 };
  const map = makeMap({ sites: [site], guards: [guardAt(1200, 450)] });
  const run = createRun(map);
  const play = (input: (tick: number) => Input): void => {
    while (run.sim.outcome === 'running') stepRun(run, input(run.sim.tick));
  };
  // Too late to finish alone. Then the second player starts the capture, and walks to the guard.
  play((tick) => (tick < 600 ? go(100, 450) : go(site.x, site.y)));
  nextRound(run);
  play((tick) => (tick < 112 ? go(site.x, site.y) : go(900, 450)));

  expect(isLiveAlive(run)).toBe(false);
  expect(run.current.length).toBeLessThan(run.sim.tick);
  expect(resultOf(run)).toMatchObject({ won: true, members: 2, timeTicks: run.sim.tick });
  expect(resimulate(map, decodeRun(recordRun(run, { createdAt: 5, source: 'player' })))).toEqual(run);
});

describe('openLastRound', () => {
  it.each(SAMPLES)('stands where the last round of a %s began', (_, run) => {
    const rounds = decodeRun(run);
    const state = openLastRound(MAP, rounds);
    expect(state).toMatchObject({ round: run.members, finished: false, current: [] });
    expect(state.sim).toMatchObject({ tick: 0, kills: 0, capture: 0, outcome: 'running' });
    expect(state.recordings).toEqual(rounds.slice(0, -1));
  });
  it('refuses a run without rounds', () => {
    expect(() => openLastRound(MAP, [])).toThrow(RecordingError);
  });
});

describe.each(SAMPLES)('a tampered %s is rejected', (_, run) => {
  it.each<[string, Partial<Run>]>([
    ['the outcome', { won: !run.won }],
    ['one member less', { members: run.members - 1 }],
    ['one member more', { members: run.members + 1 }],
    ['a better time', { timeTicks: run.timeTicks - 1 }],
    ['a worse time', { timeTicks: run.timeTicks + 1 }],
    ['more kills', { kills: run.kills + 1 }],
    ['fewer kills', { kills: run.kills - 1 }],
    ['more capture', { captureTicks: run.captureTicks + 1 }],
    ['less capture', { captureTicks: run.captureTicks - 1 }],
    ['a newer simulation', { simVersion: SIM.version + 1 }],
    ['an older simulation', { simVersion: SIM.version - 1 }],
    ['an unknown map', { mapId: 'nowhere' }],
    ['no map', { mapId: '' }],
    ['no rounds', { rounds: [] }],
  ])('with %s', (_name, change) => {
    expectRejected({ ...run, ...change });
  });

  it('with a field of a wrong type', () => {
    for (const change of [{ won: 1 }, { kills: `${run.kills}` }, { timeTicks: NaN }, { nick: 'abc' }, { source: 'admin' }]) {
      expect(() => verifyRun({ ...run, ...change } as unknown as Run)).toThrow(VerificationError);
    }
  });

  it('without its last round', () => {
    expectRejected(withRounds(run, (rounds) => rounds.slice(0, -1)));
    expectRejected({ ...run, rounds: run.rounds.slice(0, -1) }, 'members unchanged');
  });

  it('with one more round, at the end or at the start', () => {
    expectRejected(withRounds(run, (rounds) => [...rounds, rounds[0]!]));
    expectRejected(withRounds(run, (rounds) => [rounds[rounds.length - 1]!, ...rounds]));
  });

  it('with extra ticks after the end of any round', () => {
    decodeRun(run).forEach((round, i) => {
      if (round.length === SIM.roundTicks) return;
      const longer = [...round, round[round.length - 1]!];
      expectRejected(withRounds(run, (rounds) => put(rounds, i, longer)), `round ${i + 1}`);
    });
  });

  it('with missing ticks in any round', () => {
    decodeRun(run).forEach((round, i) => {
      expectRejected(withRounds(run, (rounds) => put(rounds, i, round.slice(0, -1))), `round ${i + 1}`);
      expectRejected(withRounds(run, (rounds) => put(rounds, i, [])), `round ${i + 1} is empty`);
    });
  });

  it('with a damaged byte in any round', () => {
    run.rounds.forEach((bytes, i) => {
      const damaged = bytes.slice();
      damaged[bytes.length >> 1]! ^= 1;
      expect(() => verifyRun({ ...run, rounds: put(run.rounds, i, damaged) }), `round ${i + 1}`).toThrow(RecordingError);
    });
  });
});

it('rejects a won run whose winning round is swapped with the first', () => {
  const teams = WON.filter((run) => run.members > 1);
  expect(teams.length).toBeGreaterThan(2);
  for (const run of teams) {
    const swapped = withRounds(run, (rounds) => [rounds[rounds.length - 1]!, ...rounds.slice(1, -1), rounds[0]!]);
    expectRejected(swapped, run.id);
  }
});

describe('demo runs', () => {
  const demos = loadDemoRuns();

  it.each(MAPS.map((map) => map.id))('are three on %s: a win with a small and with a large team, and a loss', (mapId) => {
    const runs = demos.filter((run) => run.mapId === mapId);
    expect(runs.map((run) => (run.won ? run.members : 'lost')).sort()).toEqual([3, 5, 'lost']);
  });

  it('are three per level, each with its own id and nick', () => {
    expect(demos).toHaveLength(27);
    expect(new Set(demos.map((run) => run.id)).size).toBe(27);
    expect(new Set(demos.map((run) => run.nick)).size).toBe(27);
  });

  it.each(demos.map((run) => [run.nick, run] as const))('%s is labelled, has a fair nick and passes', (nick, run) => {
    expect(run.source).toBe('demo');
    // Nobody should take a sample run for a person.
    expect(nick).toMatch(/BOT$/);
    expect(isValidNick(nick)).toBe(true);
    expect(isBlockedNick(nick)).toBe(false);
    expect(verifyRun(run)).toEqual(run);
  });

  it('survive packing as JSON text, like any other run', () => {
    for (const run of [...demos, ...RUNS]) {
      const text = JSON.stringify(packRun(run));
      expect(unpackRun(JSON.parse(text) as PackedRun), run.id).toEqual(run);
    }
  });
});

describe('every map can be won', () => {
  // Recorded by the bot of scripts/demo-runs.ts, not by a person.
  const wins = (winningRuns as PackedRun[]).map(unpackRun);

  it.each(MAPS.map((map) => [map.id, map] as const))('the recorded run on %s wins again', (mapId, map) => {
    const run = wins.find((r) => r.mapId === mapId)!;
    expect(run.simVersion).toBe(SIM.version);
    const replayed = resimulate(map, decodeRun(run));
    expect(replayed.sim.outcome).toBe('won');
    expect(replayed.round).toBeLessThanOrEqual(5);
    expect([replayed.round, replayed.sim.tick]).toEqual([run.members, run.timeTicks]);
  });
});
