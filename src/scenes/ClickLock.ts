import type Phaser from 'phaser';

/** Long enough for the second half of a double click and for the last shots of a fight. */
const LOCK_MS = 400;

/**
 * Ignores clicks right after a screen has opened: they were meant for the one
 * before. The time counts from the frame after the first picture of the screen,
 * because preparing and showing it can take a while on a slow computer. Uses the
 * real clock: the scene clock stands still in create().
 */
export class ClickLock {
  private shownAt = Infinity;

  constructor(scene: Phaser.Scene) {
    scene.events.once('render', () => {
      scene.events.once('update', () => { this.shownAt = performance.now(); });
    });
  }

  readonly isOpen = (): boolean => performance.now() - this.shownAt >= LOCK_MS;
}
