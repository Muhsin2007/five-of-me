import type Phaser from 'phaser';
import { MOST_STARS } from '../goals/stars';
import { COLOR } from './palette';

/** Three flat marks: the earned ones are full, the others are outlines. */
export class Stars {
  private readonly marks: Phaser.GameObjects.Star[];
  private dark = false;

  /** `x` is the left edge, `y` the middle. */
  constructor(scene: Phaser.Scene, x: number, y: number, private count: number, size = 13) {
    this.marks = Array.from({ length: MOST_STARS }, (_, i) =>
      scene.add.star(x + size + i * Stars.step(size), y, 5, size * 0.45, size).setDepth(21).setName('star'));
    this.paint();
  }

  /** From one mark to the next. */
  static step(size: number): number {
    return 2 * size + 4;
  }

  setCount(count: number): void {
    this.count = count;
    this.paint();
  }

  /** On the bar of a selected row. */
  setDark(dark: boolean): void {
    this.dark = dark;
    this.paint();
  }

  destroy(): void {
    for (const mark of this.marks) mark.destroy();
  }

  private paint(): void {
    const full = this.dark ? COLOR.background : COLOR.text;
    const empty = this.dark ? COLOR.background : COLOR.secondary;
    this.marks.forEach((mark, i) => {
      if (i < this.count) mark.setFillStyle(full, 1).setStrokeStyle();
      else mark.setFillStyle().setStrokeStyle(2, empty, 1);
    });
  }
}
