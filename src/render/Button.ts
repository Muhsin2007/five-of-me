import type Phaser from 'phaser';
import { audio } from '../audio';
import { fitText } from './fit';
import { label } from './label';
import { COLOR, DARK, SECONDARY, TEXT } from './palette';
import type { Stars } from './Stars';

export interface ButtonOptions {
  /** Font size of the text. */
  readonly size?: number;
  /** A short remark at the right end of the row. */
  readonly note?: string;
  /** How tests find the button. Defaults to the text. */
  readonly name?: string;
  /** Size of the bar. Without a width it is as wide as the text. */
  readonly width?: number;
  readonly height?: number;
  /** Cannot be used right now: grey, and nothing happens. */
  readonly disabled?: boolean;
  /** Which part of the text stands at `x`. */
  readonly align?: 'left' | 'center' | 'right';
  /** Has a dark edge, for words that stand on the map. */
  readonly outlined?: boolean;
  /** Keeps a grey ground: the run of the player, or the chosen level. */
  readonly marked?: boolean;
  /** The button ignores presses while this returns false. */
  readonly ready?: () => boolean;
}

/** From the edge of the bar to the text. */
export const PAD = 18;
/** How far the text gives way while the button is held down. */
const PUSH = 2;

/**
 * A word on the screen that can be clicked. It has no box: the one that is
 * selected or under the mouse gets a bar in the text colour. It reacts to a
 * full click: pressed and released on it. A press that began before the button
 * appeared, or on another screen, does nothing.
 */
export class Button {
  /** Called when the mouse arrives. A menu moves its selection here. */
  onHover: (() => void) | null = null;

  readonly name: string;

  private readonly box: Phaser.GameObjects.Rectangle;
  private readonly text: Phaser.GameObjects.Text;
  private readonly note: Phaser.GameObjects.Text;
  /** More texts of the row, with the colours they have while it is not selected. */
  private readonly cells: { readonly text: Phaser.GameObjects.Text; readonly color: string }[] = [];
  private stars: Stars | null = null;
  private readonly ready: () => boolean;
  private readonly at: { x: number; y: number };
  private readonly fitted: boolean;
  /** 0 left, 0.5 centre, 1 right. */
  private readonly origin: number;
  private marked: boolean;
  private selected = false;
  private pressed = false;
  private disabled: boolean;
  /** A tab that is open stays bright, the others are grey. */
  private quiet = false;

  /** `x` is the left edge of the text unless `align` says otherwise, `y` its middle. */
  constructor(
    scene: Phaser.Scene, x: number, y: number, text: string, private readonly onClick: () => void, options: ButtonOptions = {},
  ) {
    const { size = 46, note = '', width, height = 66, disabled = false, align = 'left', outlined, marked = false, ready = () => true } = options;
    this.name = options.name ?? text;
    this.ready = ready;
    this.disabled = disabled;
    this.at = { x, y };
    this.fitted = width === undefined;
    this.origin = { left: 0, center: 0.5, right: 1 }[align];
    this.marked = marked;
    this.box = scene.add.rectangle(x, y, width ?? 1, height, COLOR.text).setName(`button:${this.name}`);
    this.box.setDepth(20).setInteractive({ useHandCursor: true });
    this.text = label(scene, x, y, size, text, TEXT, this.origin, 600).setDepth(21);
    if (outlined) this.text.setStroke(DARK, 4);
    // Both stand on one line, although the note is smaller.
    this.note = label(scene, x, y + size * 0.13, 24, note, SECONDARY, 1).setDepth(21);
    this.place();
    this.paint();

    this.box.on('pointerover', () => {
      if (this.disabled) return;
      if (!this.selected) audio.play('hover');
      if (this.onHover) this.onHover();
      else this.setSelected(true);
    });
    this.box.on('pointerout', () => {
      this.pressed = false;
      if (this.onHover) this.paint();
      else this.setSelected(false);
    });
    this.box.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.pressed = pointer.leftButtonDown() && !this.disabled && ready();
      this.paint();
    });
    this.box.on('pointerup', () => {
      if (!this.pressed) return;
      this.pressed = false;
      this.paint();
      this.activate();
    });
  }

  /** False while it is hidden or disabled. */
  get isUsable(): boolean {
    return this.box.visible && !this.disabled;
  }

  get isSelected(): boolean {
    return this.selected;
  }

  /** Where it stands, for the arrow keys. */
  get middle(): { readonly x: number; readonly y: number } {
    return this.box;
  }

  /** The right edge of the bar. */
  get right(): number {
    return this.box.x + this.box.width / 2;
  }

  /** Makes a text part of the row: it turns dark on the bar, and goes when the button goes. */
  attach(text: Phaser.GameObjects.Text): this {
    this.cells.push({ text: text.setDepth(21), color: String(text.style.color) });
    this.paint();
    return this;
  }

  /** The same with the stars of a level. */
  attachStars(stars: Stars): this {
    this.stars = stars;
    this.paint();
    return this;
  }

  /** What a click does. Also called for the Enter key. */
  activate(): void {
    if (!this.isUsable || !this.ready()) return;
    audio.play('click');
    this.onClick();
  }

  setSelected(selected: boolean): this {
    this.selected = selected;
    if (!selected) this.pressed = false;
    this.paint();
    return this;
  }

  setVisible(visible: boolean): this {
    if (visible === this.box.visible) return this;
    this.box.setVisible(visible);
    this.text.setVisible(visible);
    this.note.setVisible(visible);
    // A button that vanishes under the cursor never hears that the cursor has left it.
    return this.setSelected(false);
  }

  setText(text: string): this {
    this.text.setText(text);
    this.place();
    return this;
  }

  setNote(note: string): this {
    this.note.setText(note);
    this.fitNote();
    return this;
  }

  setDisabled(disabled: boolean): this {
    this.disabled = disabled;
    return this.setSelected(this.selected && !disabled);
  }

  setQuiet(quiet: boolean): this {
    this.quiet = quiet;
    this.paint();
    return this;
  }

  setMarked(marked: boolean): this {
    this.marked = marked;
    this.paint();
    return this;
  }

  destroy(): void {
    this.box.destroy();
    this.text.destroy();
    this.note.destroy();
    for (const { text } of this.cells) text.destroy();
    this.stars?.destroy();
  }

  private place(): void {
    if (this.fitted) {
      this.box.setSize(this.text.width + 2 * PAD, this.box.height);
      this.box.input?.hitArea.setSize(this.box.width, this.box.height);
      this.box.setOrigin(0.5);
    }
    const middle = this.box.width / 2 - PAD;
    this.box.setX(this.at.x + middle * (1 - 2 * this.origin));
    this.note.setX(this.box.x + middle);
    this.fitNote();
  }

  /** A remark in a row never touches the text. */
  private fitNote(): void {
    if (!this.fitted && this.note.text) fitText(this.note, this.box.width - 2 * PAD - this.text.width - PAD);
  }

  private paint(): void {
    const push = this.pressed ? PUSH : 0;
    if (this.selected) this.box.setFillStyle(this.pressed ? COLOR.pressed : COLOR.text, 1);
    else this.box.setFillStyle(COLOR.quiet, this.marked ? 1 : 0);
    const plain = this.disabled || this.quiet ? SECONDARY : TEXT;
    this.text.setColor(this.selected ? DARK : plain).setY(this.at.y + push);
    for (const { text, color } of this.cells) text.setColor(this.selected ? DARK : color);
    this.stars?.setDark(this.selected);
    this.note.setColor(this.selected ? DARK : SECONDARY).setY(this.at.y + this.text.height * 0.1 + push);
  }
}
