import type Phaser from 'phaser';
import { label } from './label';
import { DARK, DEPTH, TEXT } from './palette';

/** Characters from right to left: tenths, point, seconds, tens. */
const SLOTS = 4;

/**
 * The time that is left. Every digit has its own place: in the typeface a 1 is
 * narrower than an 8, and a line drawn as one text would shake ten times a second.
 */
export class Clock {
  private readonly slots: Phaser.GameObjects.Text[];
  private readonly digit: number;
  private readonly point: number;
  private shown = '';

  constructor(scene: Phaser.Scene, private readonly x: number, y: number, size: number) {
    const measure = label(scene, 0, 0, size, '0', TEXT, 0, 700);
    const widthOf = (text: string): number => measure.setText(text).width;
    this.digit = Math.max(...Array.from('0123456789', widthOf));
    this.point = widthOf('.');
    measure.destroy();
    this.slots = Array.from({ length: SLOTS }, () =>
      label(scene, x, y, size, '', TEXT, 0.5, 700).setStroke(DARK, 6).setDepth(DEPTH.hud));
  }

  /** `text` has one digit after the point, such as 6.4 or 15.0. */
  set(text: string): void {
    if (text === this.shown) return;
    const { digit, point } = this;
    // Centred, and only the change from two digits to one moves it.
    const width = (text.length - 1) * digit + point;
    let left = this.x - width / 2;
    this.slots.forEach((slot, i) => {
      const char = text[i] ?? '';
      const room = char === '.' ? point : digit;
      slot.setText(char).setX(left + room / 2);
      left += room;
    });
    this.shown = text;
  }

  setVisible(visible: boolean): void {
    this.slots.forEach((slot) => slot.setVisible(visible));
  }
}
