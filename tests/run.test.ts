import { describe, expect, it } from 'vitest';
import type { MapData } from '../src/maps/types';
import { SIM } from '../src/config';
import { hashState } from '../src/sim/hash';
import { createRun, isLiveAlive, liveIndex, nextRound, stepRun, type RunState } from '../src/sim/run';
import { createState } from '../src/sim/sim';
import type { Input, Member } from '../src/sim/types';
import { fire, go, guardAt, makeMap, roundScript } from './helpers';

const VISION = SIM.guardVisionRange;
const SPAWN = { x: 100, y: 450 };
const STAY = go(SPAWN.x, SPAWN.y);
/** The guard cannot see the spawn, but it sees a player who walks to IN_SIGHT. */
const GUARDED = makeMap({ guards: [guardAt(SPAWN.x + VISION + 100, SPAWN.y)] });
const IN_SIGHT = go(SPAWN.x + 200, SPAWN.y);
/** The guard sees the spawn: an idle player is locked on tick 1 and then killed. */
const DEADLY = makeMap({ guards: [guardAt(SPAWN.x + VISION / 2, SPAWN.y)] });
const DEADLY_TICKS = 1 + SIM.guardAimTicks;
const AT_DEADLY_GUARD = fire(SPAWN.x + VISION / 2, SPAWN.y);

function playRound(
  run: RunState,
  input: (run: RunState) => Input = () => STAY,
  afterTick: () => void = () => {},
): void {
  while (run.sim.outcome === 'running') {
    stepRun(run, input(run));
    afterTick();
  }
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe('recording', () => {
  it('stops at the death of the live player while the round goes on', () => {
    const run = createRun(GUARDED);
    playRound(run);
    expect(run.current).toHaveLength(SIM.roundTicks);
    nextRound(run);

    let deathTick = 0;
    playRound(run, () => IN_SIGHT, () => {
      if (!deathTick && !isLiveAlive(run)) deathTick = run.sim.tick;
    });
    expect(deathTick).toBeGreaterThan(0);
    expect(run.sim.tick).toBe(SIM.roundTicks);
    expect(run.current).toHaveLength(deathTick);
    nextRound(run);
    expect(run.recordings.map((r) => r.length)).toEqual([SIM.roundTicks, deathTick]);
  });

  it('is replayed exactly by the clone', () => {
    const map = makeMap({ walls: [{ x: 300, y: 300, w: 60, h: 300 }], sites: [{ x: 1500, y: 60, r: 1 }] });
    const script = roundScript(map, 3, 1);
    const run = createRun(map);
    const original: Member[] = [];
    playRound(run, () => script[run.sim.tick]!, () => original.push({ ...run.sim.members[0]! }));
    expect(original).toHaveLength(SIM.roundTicks);

    nextRound(run);
    expect(run.recordings).toEqual([script]);
    const replayed: Member[] = [];
    playRound(run, () => STAY, () => replayed.push({ ...run.sim.members[0]! }));
    expect(replayed).toEqual(original);
  });

  it('ends, but the clone lives on, when a later member kills its killer first', () => {
    // The spawn is behind the guard. The first player waits and then walks past it.
    const reach = Math.min(VISION, SIM.memberShotRange) / 2;
    const guard = { x: 800, y: 450 };
    const spawn = { x: guard.x + reach, y: guard.y };
    const run = createRun(makeMap({ spawn, guards: [guardAt(guard.x, guard.y)] }));
    const wait = SIM.memberSettleTicks * 3;
    playRound(run, ({ sim }) => (sim.tick < wait ? go(spawn.x, spawn.y) : go(guard.x - reach, guard.y)));
    const deathTick = run.sim.tick;
    expect(deathTick).toBeLessThan(SIM.roundTicks);
    nextRound(run);

    const shoot = () => fire(guard.x, guard.y);
    while (run.sim.tick < deathTick) stepRun(run, shoot());
    const clone = run.sim.members[0]!;
    expect(run.sim.kills).toBe(1);
    expect(clone).toMatchObject({ alive: true, holding: false });
    stepRun(run, shoot());
    expect(clone).toMatchObject({ alive: true, holding: true });
    playRound(run, shoot);
    expect(run.sim.tick).toBe(SIM.roundTicks);
    expect(clone.alive).toBe(true);
  });
});

describe('rounds', () => {
  it('start from an identical state with one more member', () => {
    const run = createRun(DEADLY);
    for (let round = 1; round <= SIM.maxMembers; round++) {
      expect(run.round).toBe(round);
      expect(liveIndex(run)).toBe(round - 1);
      expect(run.recordings).toHaveLength(round - 1);
      expect(run.current).toEqual([]);
      expect(run.sim).toEqual(createState(DEADLY, round));
      expect(run.sim.guards).toEqual(createState(DEADLY, 1).guards);
      expect(run.sim).toMatchObject({ tick: 0, capture: 0, kills: 0, outcome: 'running' });
      for (const m of run.sim.members) expect(m).toEqual(createState(DEADLY, 1).members[0]);
      playRound(run);
      if (round < SIM.maxMembers) nextRound(run);
    }
  });

  it('cannot be skipped: nextRound throws while the round is running', () => {
    const run = createRun(DEADLY);
    expect(() => nextRound(run)).toThrow();
    stepRun(run, STAY);
    expect(() => nextRound(run)).toThrow();
    expect(run.round).toBe(1);
    expect(run.recordings).toEqual([]);
  });

  it('end the run on a win', () => {
    const run = createRun(makeMap({ sites: [{ ...SPAWN, r: 60 }] }));
    playRound(run);
    expect(run.sim).toMatchObject({ outcome: 'won', tick: SIM.captureTicks });
    expect(run.finished).toBe(true);
    expect(() => nextRound(run)).toThrow();
  });

  it('win the run even when the live player is already dead', () => {
    // The site is close to the spawn and out of the guard's sight.
    const site = { x: SPAWN.x, y: SPAWN.y + 120, r: 60 };
    const travel = Math.ceil(120 / SIM.memberSpeed);
    const run = createRun({ ...GUARDED, sites: [site] });
    // Round 1: arrive a little too late to finish the capture alone.
    playRound(run, ({ sim }) => (sim.tick < SIM.roundTicks - SIM.captureTicks ? STAY : go(site.x, site.y)));
    expect(run.sim.outcome).toBe('lost');
    nextRound(run);
    // Round 2: capture about half, then walk into the guard's sight.
    const leave = travel + Math.floor(SIM.captureTicks / 2);
    playRound(run, ({ sim }) => (sim.tick < leave ? go(site.x, site.y) : IN_SIGHT));
    expect(isLiveAlive(run)).toBe(false);
    expect(run.sim.outcome).toBe('won');
    expect(run.finished).toBe(true);
  });

  it('end the run after the last lost round', () => {
    const run = createRun(DEADLY);
    for (let round = 1; round <= SIM.maxMembers; round++) {
      expect(run.finished).toBe(false);
      playRound(run);
      expect(run.sim.outcome).toBe('lost');
      if (round < SIM.maxMembers) nextRound(run);
    }
    expect(run.finished).toBe(true);
    expect(() => nextRound(run)).toThrow();
  });

  it('ignore input after the end', () => {
    const run = createRun(DEADLY);
    playRound(run);
    const before = hashState(run.sim);
    stepRun(run, go(700, 700));
    expect(hashState(run.sim)).toBe(before);
    expect(run.current).toHaveLength(DEADLY_TICKS);
  });
});

describe('isolation', () => {
  it('two runs on the same map share no mutable state', () => {
    const played = createRun(DEADLY);
    const idle = createRun(DEADLY);
    const before = structuredClone(idle);
    playRound(played);
    nextRound(played);
    playRound(played, () => AT_DEADLY_GUARD);
    expect(idle).toEqual(before);
  });

  it('never writes to the map', () => {
    const map: MapData = deepFreeze({
      ...DEADLY,
      walls: [{ x: 20, y: 300, w: 60, h: 60 }],
      guards: [
        ...DEADLY.guards,
        { ...guardAt(1400, 700), patrol: [
          { x: 1400, y: 700, faceX: -1, faceY: 0, wait: 10 },
          { x: 1400, y: 780, faceX: 0, faceY: 1, wait: 10 },
        ] },
      ],
    });
    const run = createRun(map);
    playRound(run);
    nextRound(run);
    // Frozen objects throw when written to.
    playRound(run, () => AT_DEADLY_GUARD);
    expect(run.sim.outcome).not.toBe('running');
  });
});
