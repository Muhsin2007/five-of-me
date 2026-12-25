import type Phaser from 'phaser';
import { COLOR } from './palette';

/** How many pictures the graphics card gets at once. Every number up to this one needs a shader of its own. */
export const MAX_TEXTURES = 8;

/**
 * Draws once, outside the screen, whatever needs a shader. The browser builds a shader when it is first used,
 * and that would stop the first level for a third of a second.
 */
export function warmUp(scene: Phaser.Scene): void {
  const outside = -5000;
  const keys = scene.textures.getTextureKeys().slice(0, MAX_TEXTURES);
  for (let count = 1; count <= keys.length; count++) {
    for (const key of keys.slice(0, count)) scene.add.image(outside, outside, key).setDisplaySize(8, 8);
    // A shape ends the group of pictures before it.
    const shapes = scene.add.graphics().fillStyle(COLOR.text).fillRect(outside, outside, 8, 8);
    shapes.fillCircle(outside, outside, 8).lineStyle(2, COLOR.text).strokeCircle(outside, outside, 8);
  }
}
