import Phaser from 'phaser';
import { COLOR } from '../render/palette';
import { INTRO_MS, TitleArt } from '../render/TitleArt';

/** Plays once, when the page has loaded. Any click or key skips it. */
export class IntroScene extends Phaser.Scene {
  private art!: TitleArt;
  /** Time of the first frame. */
  private start: number | null = null;

  constructor() {
    super('intro');
  }

  create(): void {
    const { width, height } = this.scale;
    this.start = null;
    this.add.rectangle(width / 2, height / 2, width, height, COLOR.shade);
    this.art = new TitleArt(this, width / 2);
    this.art.draw(0);
    const skip = (): void => { this.scene.start('menu'); };
    this.input.on('pointerdown', skip);
    this.input.on('pointerdownoutside', skip);
    this.input.keyboard?.on('keydown', skip);
  }

  override update(time: number): void {
    this.start ??= time;
    // Real time, so that a slow computer drops frames and does not make it longer.
    const ms = time - this.start;
    this.art.draw(Math.min(ms, INTRO_MS));
    if (ms >= INTRO_MS) this.scene.start('menu');
  }
}
