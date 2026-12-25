import type Phaser from 'phaser';
import { portraitKey } from './art';

/** Middle of the group, and the line their feet stand on. */
const MIDDLE = 1226;
const GROUND = 688;
/** Where the feet are in a portrait, as a part of its height. */
const FEET = 0.959;
/** A bigger team stands closer together. By number of members. */
const SIZES = [
  { size: 560, step: 0 }, { size: 560, step: 235 }, { size: 560, step: 215 }, { size: 520, step: 172 }, { size: 450, step: 128 },
] as const;

/** The members who took part, side by side. The first one stands in front. */
export function drawTeam(scene: Phaser.Scene, members: number): void {
  const { size, step } = SIZES[members - 1]!;
  for (let i = members - 1; i >= 0; i--) {
    scene.add.image(MIDDLE + (i - (members - 1) / 2) * step, GROUND, portraitKey(i)).setOrigin(0.5, FEET).setDisplaySize(size, size);
  }
}
