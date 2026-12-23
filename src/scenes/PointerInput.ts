import type Phaser from 'phaser';
import { HUD } from '../config';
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
  /** When the last press before this run was made. */
  private oldPress = 0;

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
    const { mousePointer, pointer1, pointer2 } = this.plugin;
    this.steering = false;
    this.muted = true;
    this.oldPress = Math.max(mousePointer.downTime, pointer1.downTime, pointer2.downTime);
  }

  /** Ignore the current press, for example when the window lost focus during it. */
  mute(): void {
    this.muted = true;
  }

  /** Input for one tick. `self` is where the character stands. */
  read(self: { readonly x: number; readonly y: number }): Input {
    if (overPause(this.pointer())) return { x: Math.round(self.x), y: Math.round(self.y), fire: false };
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
    return pressed && !this.muted && !overPause(this.touch ? pointer2 : mousePointer);
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    this.touch = pointer.wasTouch;
    if (pointer === this.pointer()) this.steering = true;
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    this.touch = pointer.wasTouch;
    // The press that started the run on a screen above can arrive here after begin().
    if (pointer.downTime <= this.oldPress) return;
    // A new press may shoot.
    // A press on the pause button never shoots, not even when it is dragged off the button.
    if (this.touch ? pointer === this.plugin.pointer2 : pointer.button === 0) this.muted = overPause(pointer);
    // A finger that lands is a destination, just like a moved cursor.
    if (this.touch && pointer === this.pointer()) this.steering = true;
  }
}

/** A little more than the button, so that its edge is safe too. */
const PAUSE_MARGIN = 6;

function overPause({ x, y }: { readonly x: number; readonly y: number }): boolean {
  const { pause } = HUD;
  return x >= pause.x - PAUSE_MARGIN && x <= pause.x + pause.w + PAUSE_MARGIN
    && y >= pause.y - PAUSE_MARGIN && y <= pause.y + pause.h + PAUSE_MARGIN;
}

function clamp(value: number, max: number): number {
  return Math.max(0, Math.min(value, max));
}
