import type Phaser from 'phaser';
import { FONT, type Weight } from './fonts';
import { TEXT } from './palette';

/** Text, centred vertically. originX: 0 left, 0.5 centre, 1 right. */
export function label(
  scene: Phaser.Scene, x: number, y: number, size: number, text: string,
  color = TEXT, originX = 0, weight: Weight = 500,
): Phaser.GameObjects.Text {
  const style = { fontFamily: FONT, fontSize: `${size}px`, fontStyle: String(weight), color };
  return scene.add.text(x, y, text, style).setOrigin(originX, 0.5);
}
