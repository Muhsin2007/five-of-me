import type Phaser from 'phaser';
import { settings } from '../settings';
import { TITLE, portraitKey } from './art';

/** Length of the intro in ms. */
export const INTRO_MS = 2400;

/** Where the feet stand in a portrait, in pixels. */
const FEET = { x: 247.5 / 512, y: 491 / 512 } as const;

/** Where each of the five stands in the title picture, so that the portraits turn into it. */
const SEATS = [
  { x: 1097, y: 692, scale: 0.918 },
  { x: 1318, y: 628, scale: 0.744 },
  { x: 868, y: 628, scale: 0.743 },
  { x: 1470, y: 577, scale: 0.634 },
  { x: 712, y: 578, scale: 0.637 },
] as const;
/** From back to front. */
const ORDER = [3, 4, 1, 2, 0] as const;
const LOGO = { x: 300, y: 152, width: 430 } as const;

/** When each part of the intro begins, and how long it takes, in ms. */
const LEADER = { at: 0, for: 250 } as const;
const COPY = { at: 400, step: 210, for: 380 } as const;
const NAME = { at: 1450, for: 300 } as const;
const PICTURE = { at: 1850, for: 400 } as const;

/**
 * The title picture and the logo. The intro plays from 0 to INTRO_MS, the menu
 * shows the last picture of it, so one flows into the other.
 */
export class TitleArt {
  private readonly background: Phaser.GameObjects.Image;
  private readonly logo: Phaser.GameObjects.Image;
  private readonly portraits: { readonly index: number; readonly image: Phaser.GameObjects.Image }[];

  /** The menu does without the portraits. */
  constructor(scene: Phaser.Scene, depth = 0, withPortraits = false) {
    this.portraits = (withPortraits ? ORDER : []).map((index) => ({
      index, image: scene.add.image(0, 0, portraitKey(index)).setOrigin(FEET.x, FEET.y).setDepth(depth),
    }));
    this.background = scene.add.image(0, 0, TITLE.background).setOrigin(0).setDepth(depth)
      .setDisplaySize(scene.scale.width, scene.scale.height);
    this.logo = scene.add.image(LOGO.x, LOGO.y, TITLE.logo).setDepth(depth);
    this.draw(INTRO_MS);
  }

  draw(ms: number): void {
    const still = settings.reducedMotion;
    for (const { index, image } of this.portraits) {
      const seat = SEATS[index]!;
      if (index === 0) {
        image.setPosition(seat.x, seat.y).setScale(seat.scale).setAlpha(ease((ms - LEADER.at) / LEADER.for));
        continue;
      }
      const out = ease((ms - COPY.at - COPY.step * (index - 1)) / COPY.for);
      const way = still ? 1 : out;
      const from = SEATS[0];
      // They come out from behind the first one, which hides where they begin.
      image.setPosition(mix(from.x, seat.x, way), mix(from.y, seat.y, way)).setScale(mix(from.scale * 0.8, seat.scale, way))
        .setAlpha(still ? out : Math.min(1, out * 4));
    }
    this.background.setAlpha(ease((ms - PICTURE.at) / PICTURE.for));
    const name = ease((ms - NAME.at) / NAME.for);
    this.logo.setAlpha(name).setScale((LOGO.width / this.logo.width) * (still ? 1 : mix(1.2, 1, name)));
  }
}

function ease(t: number): number {
  const x = Math.max(0, Math.min(t, 1));
  return x * x * (3 - 2 * x);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
