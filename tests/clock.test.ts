import { describe, expect, it } from 'vitest';
import { SIM } from '../src/config';
import { FixedClock } from '../src/scenes/clock';

const TICK_MS = 1000 / SIM.tickRate;

describe('FixedClock', () => {
  it('advances at normal speed', () => {
    const clock = new FixedClock();

    expect(clock.advance(100)).toBe(6);
  });

  it('advances at 3x speed', () => {
    const clock = new FixedClock();

    expect(clock.advance(100, 3)).toBe(18);
  });

  it('carries leftover time between frames', () => {
    const clock = new FixedClock();

    expect(clock.advance(TICK_MS * 0.4)).toBe(0);
    expect(clock.alpha).toBeCloseTo(0.4);
    expect(clock.advance(TICK_MS * 0.7)).toBe(1);
    expect(clock.alpha).toBeCloseTo(0.1);
  });

  it('keeps alpha between 0 and 1', () => {
    const clock = new FixedClock();

    for (const [deltaMs, speed] of [[0, 1], [TICK_MS / 2, 1], [100, 3], [1000, 0.5]] as const) {
      clock.advance(deltaMs, speed);
      expect(clock.alpha).toBeGreaterThanOrEqual(0);
      expect(clock.alpha).toBeLessThanOrEqual(1);
    }
  });
});