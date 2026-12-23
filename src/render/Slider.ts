import type Phaser from 'phaser';
import { label } from './label';
import { COLOR } from './palette';

const WIDTH = 560;
const HEIGHT = 80;
/** One step is 5 %. */
const STEPS = 20;

export interface SliderOptions {
  readonly value: number;
  readonly onChange: (value: number) => void;
  /** After the mouse has let go. */
  readonly onRelease: () => void;
  /** The slider ignores presses while this returns false. */
  readonly ready: () => boolean;
}

/** A volume from 0 to 1. A press anywhere on the bar sets it, and it follows the mouse until released. */
export class Slider {
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly percent: Phaser.GameObjects.Text;
  private readonly left: number;
  private dragging = false;
  private value = 0;

  /** `x` is the middle of the bar. */
  constructor(scene: Phaser.Scene, x: number, private readonly y: number, text: string, options: SliderOptions) {
    this.left = x - WIDTH / 2;
    label(scene, this.left - 50, y, 40, text, undefined, 1);
    this.percent = label(scene, this.left + WIDTH + 50, y, 40, '', undefined, 0).setName(`percent:${text}`);
    // Much higher than the bar that is drawn, so that it is easy to hit.
    const area = scene.add.rectangle(x, y, WIDTH + 40, HEIGHT, COLOR.shade, 0.01).setName(`button:${text}`);
    area.setInteractive({ useHandCursor: true });
    this.bar = scene.add.graphics();
    this.set(options.value);

    const follow = (pointer: Phaser.Input.Pointer): void => {
      const before = this.value;
      this.set(Math.round(((pointer.x - this.left) / WIDTH) * STEPS) / STEPS);
      if (this.value !== before) options.onChange(this.value);
    };
    const release = (): void => {
      if (!this.dragging) return;
      this.dragging = false;
      options.onRelease();
    };
    area.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.leftButtonDown() || !options.ready()) return;
      this.dragging = true;
      follow(pointer);
    });
    scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.dragging) return;
      // The button was released where the page could not hear it.
      if (pointer.isDown) follow(pointer);
      else release();
    });
    scene.input.on('pointerup', release);
    scene.input.on('pointerupoutside', release);
  }

  set(value: number): void {
    this.value = Math.min(Math.max(value, 0), 1);
    const { bar, left, y } = this;
    const at = this.value * WIDTH;
    bar.clear().fillStyle(COLOR.button).fillRoundedRect(left, y - 8, WIDTH, 16, 8);
    if (at >= 16) bar.fillStyle(COLOR.ownHover).fillRoundedRect(left, y - 8, at, 16, 8);
    bar.fillStyle(COLOR.white).fillCircle(left + at, y, 20);
    this.percent.setText(`${Math.round(this.value * 100)}%`);
  }
}
