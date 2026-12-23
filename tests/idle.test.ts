import { describe, expect, it } from 'vitest';
import { IDLE_WARNING_MS, IdleTimer } from '../src/booth/idle';

/** Advances in steps and returns the times at which the timer reported the limit. */
function run(timer: IdleTimer, totalMs: number, stepMs: number): number[] {
  const reported: number[] = [];
  for (let at = stepMs; at <= totalMs; at += stepMs) if (timer.advance(stepMs)) reported.push(at);
  return reported;
}

describe.each([10_000, 15_000])('a limit of %i ms', (limit) => {
  it('is reported exactly once, in small steps', () => {
    expect(run(new IdleTimer(limit), limit * 3, 8)).toEqual([limit]);
    // Steps that do not fit: the first one at or after the limit.
    expect(run(new IdleTimer(limit), limit * 3, 17)).toEqual([Math.ceil(limit / 17) * 17]);
  });

  it('is reported exactly once after one large step', () => {
    const timer = new IdleTimer(limit);
    expect(timer.advance(limit * 5)).toBe(true);
    expect(timer.advance(limit * 5)).toBe(false);
    expect(timer.advance(0)).toBe(false);
  });

  it('starts again with every input, also after it was reached', () => {
    const timer = new IdleTimer(limit);
    expect(timer.advance(limit - 1)).toBe(false);
    timer.input();
    expect(timer.advance(limit - 1)).toBe(false);
    expect(timer.advance(1)).toBe(true);
    timer.input();
    expect(timer.advance(limit - 1)).toBe(false);
    expect(timer.advance(1)).toBe(true);
  });

  it('counts down the last five seconds', () => {
    const timer = new IdleTimer(limit);
    expect(timer.secondsLeft).toBeNull();
    timer.advance(limit - IDLE_WARNING_MS - 1);
    expect(timer.secondsLeft).toBeNull();
    const seen: (number | null)[] = [];
    timer.advance(1);
    for (let i = 0; i < 10; i++) {
      seen.push(timer.secondsLeft);
      timer.advance(500);
    }
    expect(seen).toEqual([5, 5, 4, 4, 3, 3, 2, 2, 1, 1]);
    expect(timer.secondsLeft).toBeNull();
  });

  it('hides the countdown after an input', () => {
    const timer = new IdleTimer(limit);
    timer.advance(limit - 1);
    expect(timer.secondsLeft).toBe(1);
    timer.input();
    expect(timer.secondsLeft).toBeNull();
  });
});

describe('changing the limit', () => {
  it('starts from zero', () => {
    const timer = new IdleTimer(10_000);
    timer.advance(9999);
    timer.setLimit(15_000);
    expect(timer.advance(14_999)).toBe(false);
    expect(timer.advance(1)).toBe(true);
    timer.setLimit(10_000);
    expect(timer.advance(9999)).toBe(false);
    expect(timer.advance(1)).toBe(true);
  });

  it('switches the timer off with null, which is also how it begins', () => {
    const timer = new IdleTimer();
    expect(timer.advance(1e9)).toBe(false);
    timer.setLimit(10_000);
    timer.advance(9000);
    timer.setLimit(null);
    expect([timer.secondsLeft, timer.advance(1e9)]).toEqual([null, false]);
    // Time that passed while it was off does not count.
    timer.setLimit(10_000);
    expect(timer.advance(9999)).toBe(false);
  });

  it.each([0, -1, NaN, Infinity, -Infinity])('refuses %s', (limit) => {
    expect(() => new IdleTimer(limit)).toThrow(RangeError);
    const timer = new IdleTimer(10_000);
    expect(() => timer.setLimit(limit)).toThrow(RangeError);
    // The old limit still holds.
    expect(timer.advance(10_000)).toBe(true);
  });
});

it.each([-1, -Infinity, NaN, Infinity])('ignores an elapsed time of %s', (elapsed) => {
  const timer = new IdleTimer(10_000);
  timer.advance(6000);
  expect(timer.advance(elapsed)).toBe(false);
  expect(timer.secondsLeft).toBe(4);
  expect(timer.advance(4000)).toBe(true);
});
