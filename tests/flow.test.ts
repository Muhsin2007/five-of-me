import { describe, expect, it } from 'vitest';
import { loadDemoRuns } from '../src/board/demos';
import { winsToBeat } from '../src/board/ranking';
import { recordRun, verifyRun } from '../src/board/record';
import { FLOW, SIM } from '../src/config';
import { MAPS } from '../src/maps';
import { Ghost } from '../src/replay/Ghost';
import { RunFlow, type Phase } from '../src/scenes/RunFlow';
import { hashState } from '../src/sim/hash';
import type { MapData } from '../src/maps/types';
import { Lcg, roundScript } from './helpers';

const DEMOS = loadDemoRuns();
const FRAME = 1000 / 60;

interface Options {
  readonly ghost?: Ghost | null;
  /** Called before every frame. */
  readonly each?: (flow: RunFlow, frame: number) => void;
  readonly frameMs?: (frame: number) => number;
}

/** Plays a scripted run the way the scene does, frame by frame. */
function play(map: MapData, seed: number, { ghost = null, each, frameMs = () => FRAME }: Options = {}) {
  const hashes: string[] = [];
  const phases = new Set<Phase>();
  let before = 0;
  const flow = new RunFlow(map, {
    read: (run) => roundScript(map, seed, run.round)[run.sim.tick]!,
    beforeTick: () => { before++; },
    afterTick: () => hashes.push(hashState(flow.run.sim)),
    roundStarted: () => {},
  });
  flow.start(map, ghost);
  for (let frame = 0; flow.phase !== 'over'; frame++) {
    if (frame > 200_000) throw new Error('The run never ends');
    each?.(flow, frame);
    phases.add(flow.phase);
    flow.advance(frameMs(frame));
  }
  expect(before).toBe(hashes.length);
  return { flow, hashes, phases };
}

describe.each(MAPS.map((map) => [map.id, map] as const))('pausing on %s', (_, map) => {
  const plain = play(map, 3);

  it('gives the same state after every tick as a run without a pause, and passes verification', () => {
    const rng = new Lcg(11);
    let pauses = 0;
    let resumeAt = -1;
    const paused = play(map, 3, {
      frameMs: () => rng.between(4, 40),
      each: (flow, frame) => {
        if (flow.phase === 'paused' && frame >= resumeAt) flow.resume();
        else if (rng.int(25) === 0 && flow.pause()) {
          pauses++;
          resumeAt = frame + rng.between(1, 200);
        }
      },
    });
    expect(pauses).toBeGreaterThan(20);
    expect([...paused.phases]).toEqual(expect.arrayContaining(['playing', 'transition', 'paused', 'resuming']));
    expect(paused.hashes).toEqual(plain.hashes);

    const record = (flow: RunFlow) => recordRun(flow.run, { id: 'same', createdAt: 1, source: 'player' });
    expect(record(paused.flow)).toEqual(record(plain.flow));
    expect(verifyRun(record(paused.flow))).toEqual(record(plain.flow));
  });

  it('the outlines of the champion change nothing either', () => {
    const champion = winsToBeat(DEMOS.filter((run) => run.mapId === map.id))[0]!;
    const ghost = new Ghost(champion);
    const withGhost = play(map, 3, { ghost });
    expect(withGhost.hashes).toEqual(plain.hashes);
    expect(recordRun(withGhost.flow.run, { id: 'same', createdAt: 1, source: 'player' }))
      .toEqual(recordRun(plain.flow.run, { id: 'same', createdAt: 1, source: 'player' }));
    // It really played beside the last round, and stopped at its win or together with the player.
    const ticks = withGhost.flow.run.sim.tick;
    expect(ticks).toBeGreaterThan(100);
    expect(ghost.run.sim).toMatchObject(ticks >= champion.timeTicks
      ? { outcome: 'won', tick: champion.timeTicks }
      : { outcome: 'running', tick: ticks });
    expect(ghost.run.sim).not.toBe(withGhost.flow.run.sim);
  });
});

describe('RunFlow', () => {
  const map = MAPS[0]!;
  const make = () => {
    let rounds = 0;
    const flow = new RunFlow(map, {
      read: () => ({ x: 110, y: 450, fire: false }), beforeTick: () => {}, afterTick: () => {}, roundStarted: () => { rounds++; },
    });
    return { flow, rounds: () => rounds };
  };

  it('does nothing until a run is started, and cannot be paused then', () => {
    const { flow, rounds } = make();
    flow.advance(100);
    expect([flow.phase, flow.pause(), flow.run.sim.tick, rounds()]).toEqual(['idle', false, 0, 0]);
  });

  it('stands completely still while paused, and counts 3, 2, 1 before it goes on from the same tick', () => {
    const { flow } = make();
    flow.start(map);
    for (let i = 0; i < 30; i++) flow.advance(FRAME);
    const { tick } = flow.run.sim;
    const { alpha } = flow;
    expect(tick).toBeGreaterThan(20);
    expect(flow.pause()).toBe(true);
    for (let i = 0; i < 10_000; i++) flow.advance(FRAME);
    expect([flow.phase, flow.run.sim.tick, flow.alpha]).toEqual(['paused', tick, alpha]);

    flow.resume();
    const shown: number[] = [];
    let ms = 0;
    while (flow.phase === 'resuming') {
      shown.push(flow.countdown);
      expect(flow.run.sim.tick).toBe(tick);
      flow.advance(FRAME);
      ms += FRAME;
    }
    expect([...new Set(shown)]).toEqual([3, 2, 1]);
    expect(Math.abs(ms - FLOW.resumeMs)).toBeLessThan(FRAME + 1);
    expect([flow.phase, flow.run.sim.tick]).toEqual(['playing', tick]);
    flow.advance(FRAME);
    flow.advance(FRAME);
    expect(flow.run.sim.tick - tick).toBeGreaterThanOrEqual(1);
    expect(flow.run.sim.tick - tick).toBeLessThanOrEqual(3);
  });

  it('pauses again during the countdown without forgetting what it interrupted', () => {
    const { flow } = make();
    flow.start(map);
    while (flow.phase === 'playing') flow.advance(50);
    expect(flow.phase).toBe('transition');
    flow.advance(100);
    for (let i = 0; i < 3; i++) {
      flow.pause();
      flow.resume();
      flow.advance(100);
      expect(flow.phase).toBe('resuming');
    }
    for (let i = 0; i < 30; i++) flow.advance(50);
    expect([flow.phase, flow.run.round]).toEqual(['transition', 1]);
    // Only the rest of the break is left.
    for (let ms = 100; ms < FLOW.transitionMs; ms += 50) flow.advance(50);
    expect([flow.phase, flow.run.round]).toEqual(['playing', 2]);
  });

  it('keeps nothing of an abandoned run', () => {
    const { flow } = make();
    flow.start(map, new Ghost(winsToBeat(DEMOS)[0]!));
    while (flow.run.round < 3) flow.advance(50);
    const old = flow.run;
    flow.pause();
    flow.abandon();
    expect(flow.run).not.toBe(old);
    expect(flow.run).toMatchObject({ round: 1, recordings: [], current: [], finished: false, bestKills: 0, bestCapture: 0 });
    expect(flow.run.sim).toMatchObject({ tick: 0, outcome: 'running' });
    expect([flow.phase, flow.ghost]).toEqual(['idle', null]);
    flow.resume();
    flow.advance(100);
    expect([flow.phase, flow.run.sim.tick]).toEqual(['idle', 0]);
  });

  it('cannot be paused once it is over', () => {
    const { flow } = play(map, 3);
    expect(flow.pause()).toBe(false);
    expect(flow.phase).toBe('over');
    expect(flow.run.sim.tick).toBeLessThanOrEqual(SIM.roundTicks);
  });
});

it('a damaged recording never becomes a champion', () => {
  const win = winsToBeat(DEMOS)[0]!;
  expect(() => new Ghost({ ...win, timeTicks: win.timeTicks - 1 })).toThrow();
});
