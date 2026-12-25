import type Phaser from 'phaser';
import { label } from './label';
import { COLOR, LEFT, SECONDARY, TEXT } from './palette';

/** A screen comes up out of the background. Nothing else on it moves. */
const FADE_MS = 120;

/**
 * The ground of every screen. It covers what lies below completely, so that
 * neither the clock nor the counters of a round compete with the text.
 */
export function openScreen(scene: Phaser.Scene, alpha = 1): Phaser.GameObjects.Rectangle {
  const { width, height } = scene.scale;
  const { r, g, b } = split(COLOR.background);
  if (alpha === 1) scene.cameras.main.fadeIn(FADE_MS, r, g, b);
  // Interactive, so that no click reaches the scene below.
  // Larger than the screen, so that no gap opens at the edges while it shakes.
  return scene.add.rectangle(width / 2, height / 2, width + 100, height + 100, COLOR.background, alpha).setInteractive();
}

/** The heading of a screen. */
export function heading(scene: Phaser.Scene, text: string, y = 118): Phaser.GameObjects.Text {
  return label(scene, LEFT, y, 84, text, TEXT, 0, 700);
}

/** A line of plain text at the left edge. */
export function line(
  scene: Phaser.Scene, y: number, text: string, color = SECONDARY, size = 32, x = LEFT,
): Phaser.GameObjects.Text {
  return label(scene, x, y, size, text, color);
}

function split(color: number): { r: number; g: number; b: number } {
  return { r: color >> 16, g: (color >> 8) & 255, b: color & 255 };
}

/** The largest thing on the screens after a run, with a small line above it. */
export function showHeadline(scene: Phaser.Scene, above: string, text: string): Phaser.GameObjects.Text {
  line(scene, 105, above);
  const headline = label(scene, LEFT, 218, 190, text, TEXT, 0, 700);
  // Words are longer than a time, and have to end before the pictures begin.
  if (headline.width > HEADLINE_WIDTH) headline.setFontSize(Math.floor((190 * HEADLINE_WIDTH) / headline.width));
  return headline;
}

const HEADLINE_WIDTH = 760;
