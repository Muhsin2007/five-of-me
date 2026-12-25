import type Phaser from 'phaser';
import { TITLE_BACKGROUND } from './art';
import { label } from './label';
import { LEFT, TEXT } from './palette';

/** The soldier in front of the wall, with four shadows. The left part of the picture is empty. */
export function drawTitlePicture(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const { width, height } = scene.scale;
  return scene.add.image(0, 0, TITLE_BACKGROUND).setOrigin(0).setDisplaySize(width, height);
}

/** The name of the game on two lines. */
export function drawTitle(scene: Phaser.Scene): Phaser.GameObjects.Text {
  return label(scene, LEFT, 215, 147, 'Five\nof Me', TEXT, 0, 700).setLineSpacing(-37).setName('title');
}
