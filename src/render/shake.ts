import type Phaser from 'phaser';
import { settings } from '../settings';

/** A short jolt, unless it is switched off in the settings. */
export function shake(scene: Phaser.Scene): void {
  if (settings.current.screenShake) scene.cameras.main.shake(140, 0.004);
}
