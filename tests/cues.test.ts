import { describe, expect, it } from 'vitest';
import { cuesOf, tensionOf } from '../src/audio/cues';
import { SOUNDS, type Cue } from '../src/audio/sounds';
import { hintFor } from '../src/board/hints';
import { SIM } from '../src/config';
import { createRun, stepRun } from '../src/sim/run';
import type { MapData } from '../src/maps/types';
import type { Input } from '../src/sim/types';
import { fire, go, guardAt, makeMap } from './helpers';

/** Plays one round and notes what is heard on which tick. */
function listen(map: MapData, input: (tick: number) => Input) {
  const run = createRun(map);
  const log: { cue: Cue; pitch: number; tick: number }[] = [];
  const tension: number[] = [];
  while (run.sim.outcome === 'running') {
    stepRun(run, input(run.sim.tick));
    for (const heard of cuesOf(run)) log.push({ ...heard, tick: run.sim.tick });
    tension.push(tensionOf(run.sim));
  }
  const of = (cue: Cue) => log.filter((entry) => entry.cue === cue);
  return { run, log, tension, of };
}

describe('what a run sounds like', () => {
  it('warns when a guard locks on, then rises until it shoots', () => {
    const { of, tension } = listen(makeMap({ guards: [guardAt(400, 450)] }), () => go(100, 450));
    const [lock] = of('lock');
    const [shot] = of('guardShot');
    expect(lock).toBeDefined();
    expect(shot!.tick - lock!.tick).toBeGreaterThanOrEqual(SIM.guardAimTicks - 1);
    expect(of('memberDied')).toHaveLength(1);
    const rising = tension.slice(lock!.tick, shot!.tick - 1);
    expect(rising.length).toBeGreaterThan(20);
    for (let i = 1; i < rising.length; i++) expect(rising[i]).toBeGreaterThan(rising[i - 1]!);
    expect(Math.max(...tension)).toBeLessThanOrEqual(1);
    // Nobody aims any more once the round is over.
    expect(tension.at(-1)).toBe(0);
  });

  it('sounds like metal when a Shield blocks a shot, and not like a hit', () => {
    const { of } = listen(makeMap({ guards: [guardAt(400, 450, -1, 0, 'shield')] }), () => fire(400, 450));
    expect(of('blocked').length).toBeGreaterThan(0);
    expect(of('blocked').map(({ tick }) => tick)).toEqual(of('shot').map(({ tick }) => tick));
    expect(of('hit')).toHaveLength(0);
  });

  it('rises for as long as the aim of a Sniper takes', () => {
    const { of, tension } = listen(makeMap({ guards: [guardAt(900, 450, -1, 0, 'sniper')] }), () => go(100, 450));
    const [lock] = of('lock');
    expect(of('guardShot')[0]!.tick - lock!.tick).toBe(SIM.sniperAimTicks);
    const half = SIM.sniperAimTicks / 2;
    expect(tension[lock!.tick - 1 + half]).toBeCloseTo(0.5, 9);
  });

  it('plays an alarm for a Scout instead of the warning, because nobody is about to be shot', () => {
    const { of, tension } = listen(makeMap({ guards: [guardAt(400, 450, -1, 0, 'scout')] }), () => go(100, 450));
    expect([of('alarm').length, of('lock').length, of('guardShot').length]).toEqual([1, 0, 0]);
    expect(new Set(tension)).toEqual(new Set([0]));
  });

  it('is quiet while nobody aims, and counts the last three seconds', () => {
    const { of, tension } = listen(makeMap(), () => go(100, 450));
    expect(new Set(tension)).toEqual(new Set([0]));
    expect(of('lastSeconds').map(({ tick }) => (SIM.roundTicks - tick) / SIM.tickRate)).toEqual([3, 2, 1]);
  });

  it('has a sound for shots, a hit, a rising capture and the win', () => {
    const map = makeMap({ sites: [{ x: 300, y: 450, r: 60 }], guards: [guardAt(600, 450, 1)] });
    const { of } = listen(map, (tick) => (tick < 60 ? go(300, 450) : fire(600, 450)));
    expect(of('shot').length).toBeGreaterThan(0);
    expect(of('hit')).toHaveLength(1);
    const pitches = of('capture').map(({ pitch }) => pitch);
    expect(pitches.length).toBeGreaterThan(5);
    expect(pitches).toEqual([...pitches].sort((a, b) => a - b));
    expect(new Set(pitches).size).toBe(pitches.length);
    expect(of('win')).toHaveLength(1);
    expect(of('loss')).toHaveLength(0);
  });
});

it('the warning is among the most important sounds, and every sound is short and moderate', () => {
  const higher = Object.entries(SOUNDS).filter(([, sound]) => sound.priority > SOUNDS.lock.priority).map(([cue]) => cue);
  expect(higher.sort()).toEqual(['loss', 'win']);
  for (const [cue, { parts }] of Object.entries(SOUNDS)) {
    for (const part of parts) {
      expect(part.length, cue).toBeLessThanOrEqual(1);
      expect(part.gain, cue).toBeLessThanOrEqual(0.4);
      expect(Math.min(part.from, part.to ?? part.from), cue).toBeGreaterThan(20);
    }
  }
});

describe('hints after a loss', () => {
  it.each([
    [0, 0, /distract/], [2, 0, /looks at a copy/], [5, 0, /circle earlier/], [1, 20, /Stay in the circle/],
  ])('%i guards and %i ticks of capture', (kills, captureTicks, text) => {
    expect(hintFor({ kills, captureTicks }, 5)).toMatch(text);
  });
  it('explains two sites to somebody who gets past the first guard', () => {
    expect(hintFor({ kills: 1, captureTicks: 0 }, 5, 2)).toMatch(/Both circles/);
    expect(hintFor({ kills: 1, captureTicks: 20 }, 5, 2)).toMatch(/Both circles/);
    expect(hintFor({ kills: 0, captureTicks: 0 }, 5, 2)).toMatch(/distract/);
  });
  it('are short', () => {
    for (const kills of [0, 1, 5]) for (const captureTicks of [0, 50]) for (const sites of [1, 2]) {
      expect(hintFor({ kills, captureTicks }, 5, sites).length).toBeLessThan(75);
    }
  });
});
