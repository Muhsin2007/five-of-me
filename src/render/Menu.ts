import type Phaser from 'phaser';
import { Button, PAD, type ButtonOptions } from './Button';
import { LEFT } from './palette';

export interface Row extends ButtonOptions {
  readonly text: string;
  readonly onClick: () => void;
}

export interface ListOptions {
  /** Middle of the first row. */
  readonly y: number;
  readonly x?: number;
  /** From one row to the next. */
  readonly step?: number;
  readonly width?: number;
  readonly size?: number;
  readonly ready?: () => boolean;
}

/** From the edge of the bar to the edge of the bar. */
const WIDTH = 430;
const STEP = 66;

/**
 * Everything on a screen that can be clicked, in reading order. Exactly one of
 * them is selected: the first one when the screen opens, then the one the mouse
 * went to last. The arrow keys and Enter do the same without a mouse.
 */
export class Menu {
  private readonly buttons: Button[] = [];

  /** `enter` is false where the Enter key has a meaning of its own. */
  constructor(scene: Phaser.Scene, { enter = true }: { readonly enter?: boolean } = {}) {
    const { keyboard } = scene.input;
    const move = (x: number, y: number) => (event: KeyboardEvent): void => {
      event.preventDefault();
      this.move(x, y);
    };
    keyboard?.on('keydown-UP', move(0, -1));
    keyboard?.on('keydown-LEFT', move(-1, 0));
    keyboard?.on('keydown-DOWN', move(0, 1));
    keyboard?.on('keydown-RIGHT', move(1, 0));
    if (enter) {
      keyboard?.on('keydown-ENTER', (event: KeyboardEvent) => {
        if (!event.repeat) this.selected?.activate();
      });
    }
  }

  get selected(): Button | undefined {
    return this.buttons.find((button) => button.isSelected);
  }

  add(button: Button): Button {
    this.buttons.push(button);
    button.onHover = () => this.select(button);
    return button;
  }

  /** A column of words, all with the same left edge. */
  list(scene: Phaser.Scene, rows: readonly Row[], { x = LEFT, y, step = STEP, width = WIDTH, size, ready }: ListOptions): Button[] {
    return rows.map(({ text, onClick, ...options }, i) =>
      this.add(new Button(scene, x, y + i * step, text, onClick, { width, height: step, size, ready, ...options })));
  }

  /** Forgets all buttons, before a screen draws them again. */
  clear(): void {
    this.buttons.length = 0;
  }

  /** The button of this name, or the first one when it is gone. */
  selectNamed(name: string): void {
    const button = this.buttons.find((other) => other.name === name && other.isUsable);
    if (button) this.select(button);
    else this.selectFirst();
  }

  select(button: Button | undefined): void {
    for (const other of this.buttons) if (other !== button && other.isSelected) other.setSelected(false);
    if (button && !button.isSelected) button.setSelected(true);
  }

  selectFirst(): void {
    this.select(this.buttons.find((button) => button.isUsable));
  }

  /** To the nearest button in that direction. At the end of a column or a row it starts again. */
  private move(x: number, y: number): void {
    const from = this.selected;
    if (!from) return this.selectFirst();
    const at = this.buttons.filter((button) => button.isUsable && button !== from).map((button) => {
      const dx = button.middle.x - from.middle.x;
      const dy = button.middle.y - from.middle.y;
      return { button, ahead: dx * x + dy * y, beside: Math.abs(dx * y + dy * x) };
    });
    const nearest = (some: typeof at): Button | undefined =>
      some.sort((a, b) => a.ahead + 2 * a.beside - (b.ahead + 2 * b.beside))[0]?.button;
    const next = nearest(at.filter((other) => other.ahead > 1))
      // Only within the same column or row, so that an arrow never jumps sideways.
      ?? nearest(at.filter((other) => other.ahead < -1 && other.beside < SAME_LINE));
    if (next) this.select(next);
  }
}

/** Middles that are closer than this count as one column or one row. */
const SAME_LINE = 60;

/** Where the note of a row in a list ends. */
export const NOTE_END = LEFT - PAD + WIDTH - PAD;
