import { describe, expect, it } from 'vitest';
import { Motion, RECOIL_MS, SPIN_MS, pulse } from '../src/render/motion';

const FRAME = 1000 / 60;
const SPEED = 0.2;

/** Extremes of everything a unit does in this many ms. */
function watch(motion: Motion, ms: number, speed: number): { scale: number; turn: number; back: number } {
  const most = { scale: 0, turn: 0, back: 0 };
  for (let t = 0; t < ms; t += FRAME) {
    motion.advance(FRAME, speed * FRAME);
    const { scale, turn, back } = motion.posture(false);
    most.scale = Math.max(most.scale, Math.abs(scale - 1));
    most.turn = Math.max(most.turn, Math.abs(turn));
    most.back = Math.max(most.back, back);
  }
  return most;
}

describe('movements of a unit', () => {
  it('bobs and sways while it walks, within 3 percent and 2 degrees', () => {
    const { scale, turn } = watch(new Motion(), 3000, SPEED);
    expect(scale).toBeGreaterThan(0.02);
    expect(scale).toBeLessThanOrEqual(0.03 + 1e-9);
    expect(turn).toBeGreaterThan(Math.PI / 120);
    expect(turn).toBeLessThanOrEqual(Math.PI / 90 + 1e-9);
  });

  it('stands still, also after a walk', () => {
    const motion = new Motion();
    expect(watch(motion, 1000, 0)).toEqual({ scale: 0, turn: 0, back: 0 });
    watch(motion, 500, SPEED);
    watch(motion, 200, 0);
    expect(watch(motion, 1000, 0)).toEqual({ scale: 0, turn: 0, back: 0 });
  });

  it('is pushed back by a shot, at most 4 units, and has returned after 0.12 s', () => {
    const motion = new Motion();
    motion.shoot();
    const { back } = watch(motion, RECOIL_MS - FRAME, 0);
    expect(back).toBeGreaterThan(2.5);
    expect(back).toBeLessThanOrEqual(4);
    motion.advance(FRAME * 2, 0);
    expect(motion.posture(false).back).toBe(0);
  });

  it('turns once around itself for an alarm, and faces the same way again afterwards', () => {
    const motion = new Motion(true);
    motion.spin();
    let before = 0;
    for (let t = FRAME; t < SPIN_MS; t += FRAME) {
      motion.advance(FRAME, 0);
      const { turn } = motion.posture(false);
      expect(turn).toBeGreaterThan(before);
      before = turn;
      expect(motion.posture(true).turn).toBe(0);
    }
    expect(before).toBeGreaterThan(Math.PI * 1.9);
    expect(before).toBeLessThanOrEqual(Math.PI * 2);
    motion.advance(FRAME * 2, 0);
    expect(motion.posture(false).turn).toBe(0);
  });

  it('only hovers if it is a machine that hovers', () => {
    const heights = (motion: Motion): number[] => Array.from({ length: 200 }, () => {
      motion.advance(FRAME, 0);
      return motion.posture(false).height;
    });
    expect(Math.max(...heights(new Motion()))).toBe(0);
    const hovering = heights(new Motion(true));
    expect(Math.min(...hovering)).toBeLessThan(0.05);
    expect(Math.max(...hovering)).toBeGreaterThan(0.95);
  });

  it('does nothing with reduced motion', () => {
    const motion = new Motion(true);
    motion.shoot();
    motion.advance(FRAME, SPEED * FRAME);
    expect(motion.posture(true)).toEqual({ scale: 1, turn: 0, back: 0, height: 0 });
  });

  it('does not move while the game is paused', () => {
    const motion = new Motion(true, 0.4);
    motion.advance(FRAME, SPEED * FRAME);
    const before = motion.posture(false);
    motion.advance(0, 0);
    expect(motion.posture(false)).toEqual(before);
  });

  it('pulses between 0 and 1', () => {
    expect(pulse(0, 1600)).toBeCloseTo(0);
    expect(pulse(800, 1600)).toBeCloseTo(1);
    expect(pulse(1600, 1600)).toBeCloseTo(0);
  });
});
