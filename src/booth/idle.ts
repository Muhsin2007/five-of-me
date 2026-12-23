/** The countdown is shown for this long before the limit. */
export const IDLE_WARNING_MS = 5000;

/** Measures how long nobody has touched the game. It has no clock of its own: time is passed in. */
export class IdleTimer {
  private limitMs: number | null = null;
  private idleMs = 0;
  private expired = false;

  constructor(limitMs: number | null = null) {
    this.setLimit(limitMs);
  }

  /** Starts again from zero. Null switches the timer off. */
  setLimit(limitMs: number | null): void {
    if (limitMs !== null && !(Number.isFinite(limitMs) && limitMs > 0)) {
      throw new RangeError(`An idle limit must be a finite number above 0, not ${limitMs}`);
    }
    this.limitMs = limitMs;
    this.input();
  }

  /** Somebody is there. */
  input(): void {
    this.idleMs = 0;
    this.expired = false;
  }

  /** Returns true exactly once, when the limit is reached. */
  advance(elapsedMs: number): boolean {
    if (this.limitMs === null || this.expired || !Number.isFinite(elapsedMs) || elapsedMs < 0) return false;
    this.idleMs += elapsedMs;
    this.expired = this.idleMs >= this.limitMs;
    return this.expired;
  }

  /** 5 to 1 during the last seconds, otherwise null. */
  get secondsLeft(): number | null {
    if (this.limitMs === null || this.expired) return null;
    const left = this.limitMs - this.idleMs;
    return left > IDLE_WARNING_MS ? null : Math.ceil(left / 1000);
  }
}
