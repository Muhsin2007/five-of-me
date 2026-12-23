import type Phaser from 'phaser';
import { audio } from '../audio';
import { label } from './label';
import { COLOR } from './palette';

export interface ButtonOptions {
  /** Font size of the text. */
  readonly size?: number;
  readonly fill?: number;
  readonly hover?: number;
  /** How tests find the button. Defaults to the text. */
  readonly name?: string;
  /** Drawn instead of a text. */
  readonly icon?: 'pause';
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
  private readonly icon: Phaser.GameObjects.Graphics | null = null;
  private readonly fill: number;
  private pressed = false;

  constructor(
    scene: Phaser.Scene, x: number, y: number, width: number, height: number,
    text: string, onClick: () => void, options: ButtonOptions = {},
  ) {
    const { size = 38, fill = COLOR.button, hover = COLOR.buttonHover, ready = () => true } = options;
    this.fill = fill;
    this.box = scene.add.rectangle(x, y, width, height, fill).setName(`button:${options.name ?? text}`);
    this.box.setDepth(20).setInteractive({ useHandCursor: true });
    this.text = label(scene, x, y, size, text).setDepth(21);

    if (options.icon === 'pause') {
      this.icon = scene.add.graphics().setDepth(21).fillStyle(COLOR.white, 1);
      this.icon.fillRect(x - 15, y - 18, 11, 36).fillRect(x + 4, y - 18, 11, 36);
    }

    this.box.on('pointerover', () => {
      this.box.setFillStyle(hover);
      audio.play('hover');
    });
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
      audio.play('click');
      onClick();
    });
  }

  setVisible(visible: boolean): this {
    if (visible === this.box.visible) return this;
    this.pressed = false;
    // A button that vanishes under the cursor never hears that the cursor has left it.
    this.box.setVisible(visible).setFillStyle(this.fill);
    this.text.setVisible(visible);
    this.icon?.setVisible(visible);
    return this;
  }

  setText(text: string): this {
    this.text.setText(text);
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
    this.icon?.destroy();
  }
}
