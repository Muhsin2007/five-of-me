import type Phaser from 'phaser';
import { label } from './label';
import { COLOR, LEFT, SECONDARY, TEXT } from './palette';

const BAR = { x: 480, width: 480, height: 80 } as const;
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
  private dragging = false;
  private value = 0;

  constructor(scene: Phaser.Scene, private readonly y: number, text: string, options: SliderOptions) {
    label(scene, LEFT, y, 46, text, TEXT, 0, 600);
    this.percent = label(scene, BAR.x + BAR.width + 36, y, 32, '', SECONDARY).setName(`percent:${text}`);
    // Much higher than the bar that is drawn, so that it is easy to hit.
    const area = scene.add.rectangle(BAR.x + BAR.width / 2, y, BAR.width + 40, BAR.height, COLOR.background, 0.01).setName(`button:${text}`);
    area.setInteractive({ useHandCursor: true });
    this.bar = scene.add.graphics();
    this.set(options.value);

    const follow = (pointer: Phaser.Input.Pointer): void => {
      const before = this.value;
      this.set(Math.round(((pointer.x - BAR.x) / BAR.width) * STEPS) / STEPS);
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
    const { bar, y } = this;
    const at = this.value * BAR.width;
    bar.clear().fillStyle(COLOR.quiet).fillRect(BAR.x, y - 5, BAR.width, 10);
    bar.fillStyle(COLOR.text).fillRect(BAR.x, y - 5, at, 10).fillRect(BAR.x + at - 5, y - 20, 10, 40);
    this.percent.setText(`${Math.round(this.value * 100)}%`);
  }
}
