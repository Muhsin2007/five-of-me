/** Long enough for the second half of a double click and for the last shots of a fight. */
const LOCK_MS = 400;

/**
 * Ignores clicks right after a screen has opened: they were meant for the one
 * before. Uses the real clock because the scene clock stands still in create().
 */
export class ClickLock {
  private readonly since = performance.now();

  readonly isOpen = (): boolean => performance.now() - this.since >= LOCK_MS;
}
