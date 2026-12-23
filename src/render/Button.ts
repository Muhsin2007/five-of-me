import type Phaser from 'phaser';
import { label } from './label';
import { COLOR } from './palette';

export interface ButtonOptions {
  /** Font size of the text. */
  readonly size?: number;
  readonly fill?: number;
  readonly hover?: number;
  /** How tests find the button. Defaults to the text. */
  readonly name?: string;
  /** The button ignores presses while this returns false. */
  readonly ready?: () => boolean;
}

/**
 * A rectangle that reacts to a full click: pressed and released on it. A press
 * that began before the button appeared, or on another screen, does nothing.
 */
export class Button {
  private readonly box: Phaser.GameObjects.Rectangle;
  private readonly text: Phaser.GameObjects.Text;
  private pressed = false;

  constructor(
    scene: Phaser.Scene, x: number, y: number, width: number, height: number,
    text: string, onClick: () => void, options: ButtonOptions = {},
  ) {
    const { size = 38, fill = COLOR.button, hover = COLOR.buttonHover, ready = () => true } = options;
    this.box = scene.add.rectangle(x, y, width, height, fill).setName(`button:${options.name ?? text}`);
    this.box.setDepth(20).setInteractive({ useHandCursor: true });
    this.text = label(scene, x, y, size, text).setDepth(21);

    this.box.on('pointerover', () => this.box.setFillStyle(hover));
    this.box.on('pointerout', () => {
      this.pressed = false;
      this.box.setFillStyle(fill);
    });
    this.box.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.pressed = pointer.leftButtonDown() && ready();
    });
    this.box.on('pointerup', () => {
      if (!this.pressed) return;
      this.pressed = false;
      onClick();
    });
  }

  setVisible(visible: boolean): this {
    this.pressed = false;
    this.box.setVisible(visible);
    this.text.setVisible(visible);
    return this;
  }

  setAlpha(alpha: number): this {
    this.box.setAlpha(alpha);
    this.text.setAlpha(alpha);
    return this;
  }

  destroy(): void {
    this.box.destroy();
    this.text.destroy();
  }
}
