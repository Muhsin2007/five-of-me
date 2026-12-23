import type Phaser from 'phaser';
import { label } from './label';
import { COLOR, memberColor } from './palette';

/** Length of the intro in ms. */
export const INTRO_MS = 2400;

const FIGURES = 5;
/** Seats of the five, from the middle outwards: the one who was there first stays in the middle. */
const SEATS = [0, -1, 1, -2, 2] as const;

/**
 * ARTWORK (M5): the five figures and the name. The intro plays it from 0 to
 * INTRO_MS, the menu shows its last picture, so one flows into the other.
 */
export class TitleArt {
  private readonly figures: Phaser.GameObjects.Graphics;
  private readonly name: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, private readonly middle: number, depth = 0) {
    this.figures = scene.add.graphics().setDepth(depth);
    this.name = label(scene, middle, 0, 124, 'FIVE OF ME').setDepth(depth);
  }

  draw(ms: number): void {
    // Alone, then the copies step out, then the name, then everything takes its place in the menu.
    const lift = ease((ms - 1850) / (INTRO_MS - 1850));
    const y = mix(400, 105, lift);
    const size = mix(46, 28, lift);
    const step = mix(180, 105, lift);

    this.figures.clear();
    for (let i = FIGURES - 1; i >= 0; i--) {
      const out = i === 0 ? 1 : ease((ms - 450 - 130 * (i - 1)) / 380);
      if (out <= 0) continue;
      const x = this.middle + SEATS[i]! * step * out;
      this.figures.fillStyle(memberColor(i), i === 0 ? 1 : 0.35 + 0.5 * out).fillCircle(x, y, size);
      if (i === 0) this.figures.lineStyle(size / 5, COLOR.white, 1).strokeCircle(x, y, size * 1.25);
    }
    this.name.setPosition(this.middle, mix(600, 215, lift)).setAlpha(ease((ms - 1150) / 350));
  }
}

function ease(t: number): number {
  const x = Math.max(0, Math.min(t, 1));
  return x * x * (3 - 2 * x);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
