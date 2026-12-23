import { FLOW, SIM } from '../config';

const TICK_MS = 1000 / SIM.tickRate;
/** Absorbs rounding, so that sixty frames of 1000 / 60 ms are exactly sixty ticks. */
const EPSILON = 1e-6;

/** Turns uneven frame times into a whole number of fixed simulation ticks. */
export class FixedClock {
  /** Game time in ms that has passed but has not been simulated yet. */
  private pending = 0;

  /**
   * Add one frame and return how many ticks to simulate now. Frame time above
   * FLOW.maxFrameMs is dropped, so a stall never turns into a burst of ticks.
   */
  advance(deltaMs: number, speed = 1): number {
    const frame = Math.min(Math.max(deltaMs, 0), FLOW.maxFrameMs);
    this.pending += frame * speed;
    const ticks = Math.floor(this.pending / TICK_MS + EPSILON);
    this.pending = Math.max(0, this.pending - ticks * TICK_MS);
    return ticks;
  }

  /** Position between the previous tick (0) and the current one (1), for drawing. */
  get alpha(): number {
    return Math.min(1, this.pending / TICK_MS);
  }

  reset(): void {
    this.pending = 0;
  }
}
