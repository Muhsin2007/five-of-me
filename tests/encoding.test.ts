import { describe, expect, it } from 'vitest';
import { SIM } from '../src/config';
import { MAPS } from '../src/maps';
import { RecordingError, decodeRound, encodeRound } from '../src/replay/encoding';
import type { Input } from '../src/sim/types';
import { Lcg, ScriptedRun, fire, go, roundScript } from './helpers';

const MAP = MAPS[0]!;
/** Odd seeds have a hand that shakes on every tick, even seeds a steady one. */
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

function recordings(seed: number): Input[][] {
  const { run } = new ScriptedRun(MAP, seed).finish();
  return [...run.recordings, run.current];
}

/** What decoding ends with: "ok", "RecordingError", or the text of a wrong error. */
function outcome(bytes: Uint8Array): string {
  try {
    decodeRound(bytes);
    return 'ok';
  } catch (error) {
    return error instanceof RecordingError ? 'RecordingError' : String(error);
  }
}

/** Adds a correct checksum, as documented in encoding.ts, so that only the content is wrong. */
function seal(...body: number[]): Uint8Array {
  const bytes = new Uint8Array(body.length + 4);
  bytes.set(body);
  let hash = 0x811c9dc5;
  for (const byte of body) hash = Math.imul(hash ^ byte, 0x01000193);
  new DataView(bytes.buffer).setUint32(body.length, hash >>> 0, true);
  return bytes;
}

describe('round trip', () => {
  it('is lossless for every round of seeded runs on the real map', () => {
    for (const seed of SEEDS) {
      for (const round of recordings(seed)) expect(decodeRound(encodeRound(round)), `seed ${seed}`).toEqual(round);
    }
  });

  it('is lossless for a full round', () => {
    const round = roundScript(MAP, 3, 1);
    expect(round).toHaveLength(SIM.roundTicks);
    expect(decodeRound(encodeRound(round))).toEqual(round);
  });

  it.each<[string, Input[]]>([
    ['no input at all', []],
    ['one tick', [fire(5, 7)]],
    ['a full round without a change', Array.from({ length: SIM.roundTicks }, () => go(800, 450))],
    ['a change of the button only', [go(10, 10), fire(10, 10), fire(10, 10), go(10, 10)]],
    ['a change of one axis only', [go(10, 10), go(11, 10), go(11, 9)]],
    ['jumps between the corners of the map', [go(0, 0), fire(MAP.width, MAP.height), go(0, MAP.height), go(MAP.width, 0)]],
    ['the largest coordinates', [go(0xffff, 0xffff), fire(0, 0), go(0, 0xffff), fire(0xffff, 0)]],
  ])('is lossless for %s', (_, round) => {
    expect(decodeRound(encodeRound(round))).toEqual(round);
  });

  it('reads a recording that is a part of a larger buffer', () => {
    const bytes = encodeRound([go(300, 200), fire(301, 199)]);
    const buffer = new Uint8Array(bytes.length + 10).fill(0xaa);
    buffer.set(bytes, 5);
    expect(decodeRound(buffer.subarray(5, 5 + bytes.length))).toEqual([go(300, 200), fire(301, 199)]);
  });
});

describe('size', () => {
  /** Packed without any trick: 11 bits for x, 10 bits for y and 1 bit for the button. */
  const NAIVE_BYTES_PER_TICK = 3;

  function bytesPerTick(seeds: number[]): number {
    const rounds = seeds.flatMap(recordings);
    const ticks = rounds.reduce((sum, round) => sum + round.length, 0);
    return rounds.reduce((sum, round) => sum + encodeRound(round).length, 0) / ticks;
  }

  it('is less than half of the naive form for a steady hand', () => {
    expect(bytesPerTick(SEEDS.filter((seed) => seed % 2 === 0))).toBeLessThan(NAIVE_BYTES_PER_TICK / 2);
  });

  it('is below the naive form even when the cursor shakes on every tick', () => {
    expect(bytesPerTick(SEEDS.filter((seed) => seed % 2 === 1))).toBeLessThan(NAIVE_BYTES_PER_TICK);
  });

  it('is a few bytes for a player who never moves', () => {
    expect(encodeRound(Array.from({ length: SIM.roundTicks }, () => go(110, 450))).length).toBeLessThan(20);
  });
});

describe('encoding refuses', () => {
  it.each([
    ['a fraction', 1.5], ['a negative number', -1], ['NaN', NaN], ['infinity', Infinity], ['a number that is too large', 0x10000],
  ])('%s as a coordinate', (_, bad) => {
    expect(() => encodeRound([go(1, 1), go(bad, 1)])).toThrow(RecordingError);
    expect(() => encodeRound([go(1, 1), fire(1, bad)])).toThrow(RecordingError);
  });

  it('more ticks than a round has', () => {
    const tooLong = Array.from({ length: SIM.roundTicks + 1 }, () => go(1, 1));
    expect(() => encodeRound(tooLong)).toThrow(RecordingError);
  });
});

describe('a damaged recording throws a RecordingError', () => {
  const SHORT = encodeRound(roundScript(MAP, 1, 1).slice(0, 40));
  const LONG = encodeRound(roundScript(MAP, 1, 1));

  it('after any change of any single byte', () => {
    const missed: string[] = [];
    for (let at = 0; at < SHORT.length; at++) {
      for (let change = 1; change < 256; change++) {
        const bytes = SHORT.slice();
        bytes[at]! ^= change;
        if (outcome(bytes) !== 'RecordingError') missed.push(`byte ${at} ^ ${change}: ${outcome(bytes)}`);
      }
    }
    expect(missed).toEqual([]);
  });

  it('after one changed bit in any byte of a full round', () => {
    const missed = [...LONG.keys()].filter((at) => {
      const bytes = LONG.slice();
      bytes[at]! ^= 1 << at % 8;
      return outcome(bytes) !== 'RecordingError';
    });
    expect(missed).toEqual([]);
  });

  it('when it is cut off anywhere, at the end or at the start', () => {
    const cuts = [...LONG.keys()].flatMap((n) => [LONG.slice(0, n), LONG.slice(n + 1)]);
    expect(cuts.map(outcome).filter((o) => o !== 'RecordingError')).toEqual([]);
  });

  it('when it is empty or has extra bytes', () => {
    expect(outcome(new Uint8Array(0))).toBe('RecordingError');
    for (const extra of [[0], [1], [255], [0, 0, 0, 0], [...SHORT]]) {
      expect(outcome(Uint8Array.from([...SHORT, ...extra])), `end + ${extra}`).toBe('RecordingError');
      expect(outcome(Uint8Array.from([...extra, ...SHORT])), `start + ${extra}`).toBe('RecordingError');
    }
  });

  it('when it is random bytes', () => {
    const rng = new Lcg(1);
    const noise = Array.from({ length: 2000 }, () => Uint8Array.from({ length: rng.int(60) }, () => rng.int(256)));
    expect(noise.map(outcome).filter((o) => o !== 'RecordingError')).toEqual([]);
  });
});

describe('wrong content with a correct checksum', () => {
  it('is tested with seal(), which makes readable recordings', () => {
    expect(decodeRound(seal(1, 2, 5, 2, 4))).toEqual([fire(1, 2), fire(1, 2)]);
  });

  it.each([
    ['an unknown format', [2, 0]],
    ['more ticks than a round has', [1, 0xd1, 0x05, 0xa2, 0x0b, 2, 4]],
    ['a run of zero ticks', [1, 1, 0, 0, 0, 2, 2, 4]],
    ['a run longer than the recording', [1, 1, 4, 2, 4]],
    ['a missing run', [1, 2, 2, 2, 4]],
    ['a negative coordinate', [1, 1, 2, 1, 4]],
    ['a coordinate that is too large', [1, 1, 2, 0x80, 0x80, 0x08, 4]],
    ['data after the last run', [1, 1, 2, 2, 4, 0]],
    ['an unfinished number', [1, 0x80]],
    ['a number without an end', [1, 0x80, 0x80, 0x80, 0x80, 0x01]],
  ])('throws for %s', (_, body) => {
    expect(outcome(seal(...body))).toBe('RecordingError');
  });

  it('never gives inputs outside the rules, whatever the bytes are', () => {
    const rng = new Lcg(2);
    let readable = 0;
    for (let i = 0; i < 5000; i++) {
      // Small values make runs that fit, so that some of the noise is readable.
      const bytes = seal(1, rng.int(6), ...Array.from({ length: rng.int(10) }, () => rng.int(8)));
      const result = outcome(bytes);
      expect(['ok', 'RecordingError']).toContain(result);
      if (result !== 'ok') continue;
      readable += 1;
      const inputs = decodeRound(bytes);
      expect(inputs.length).toBeLessThanOrEqual(SIM.roundTicks);
      expect(inputs.every(({ x, y }) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0)).toBe(true);
    }
    expect(readable).toBeGreaterThan(10);
  });
});
