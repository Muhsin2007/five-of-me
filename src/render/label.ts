import type Phaser from 'phaser';
import { FONT } from './palette';

/** Menu text, centred vertically. originX: 0 left, 0.5 centre, 1 right. */
export function label(
  scene: Phaser.Scene, x: number, y: number, size: number, text: string, color = '#ffffff', originX = 0.5,
): Phaser.GameObjects.Text {
  const style = { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color, align: 'center' };
  return scene.add.text(x, y, text, style).setOrigin(originX, 0.5);
}
