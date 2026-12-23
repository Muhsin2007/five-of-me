import type Phaser from 'phaser';
import type { MapData } from '../maps/types';
import type { Input } from '../sim/types';

/**
 * Turns mouse or touch into simulation input. Mouse: the cursor moves, the
 * primary button shoots. Touch: the first finger moves, a second one shoots.
 */
export class PointerInput {
  /** False until the pointer has been moved in this run: the character stands still. */
  private steering = false;
  /** True while the current press must not shoot. Releasing or pressing again ends it. */
  private muted = false;
  private touch = false;

  constructor(
    private readonly plugin: Phaser.Input.InputPlugin,
    private readonly map: MapData,
  ) {
    plugin.on('pointermove', this.onMove, this);
    plugin.on('pointerdown', this.onDown, this);
  }

  destroy(): void {
    this.plugin.off('pointermove', this.onMove, this);
    this.plugin.off('pointerdown', this.onDown, this);
  }

  get isTouch(): boolean {
    return this.touch;
  }

  /** Start of a run: forget the pointer, and ignore the click that started it. */
  begin(): void {
    this.steering = false;
    this.muted = true;
  }

  /** Ignore the current press, for example when the window lost focus during it. */
  mute(): void {
    this.muted = true;
  }

  /** Input for one tick. `self` is where the character stands. */
  read(self: { readonly x: number; readonly y: number }): Input {
    const fire = this.firing();
    const at = this.steering || fire ? this.pointer() : self;
    return {
      x: Math.round(clamp(at.x, this.map.width)),
      y: Math.round(clamp(at.y, this.map.height)),
      fire,
    };
  }

  private pointer(): Phaser.Input.Pointer {
    return this.touch ? this.plugin.pointer1 : this.plugin.mousePointer;
  }

  private firing(): boolean {
    const { mousePointer, pointer2 } = this.plugin;
    const pressed = this.touch ? pointer2.isDown : mousePointer.leftButtonDown();
    if (!pressed) this.muted = false;
    return pressed && !this.muted;
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    this.touch = pointer.wasTouch;
    if (pointer === this.pointer()) this.steering = true;
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    this.touch = pointer.wasTouch;
    // A new press may shoot. The click that starts a run is muted right after this, by begin().
    if (this.touch ? pointer === this.plugin.pointer2 : pointer.button === 0) this.muted = false;
    // A finger that lands is a destination, just like a moved cursor.
    if (this.touch && pointer === this.pointer()) this.steering = true;
  }
}

function clamp(value: number, max: number): number {
  return Math.max(0, Math.min(value, max));
}
