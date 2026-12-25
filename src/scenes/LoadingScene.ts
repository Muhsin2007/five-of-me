import Phaser from 'phaser';
import { loadArt, makeShadows } from '../render/art';
import { loadFonts } from '../render/fonts';
import { COLOR, LEFT, TEXT } from '../render/palette';
import { line } from '../render/screen';
import { warmUp } from '../render/warmUp';

const BAR = { width: 430, height: 4 } as const;

/** Loads all pictures and the typeface before anything else appears. Until then there is only a bar and no text. */
export class LoadingScene extends Phaser.Scene {
  private failed = false;

  constructor() {
    super('loading');
  }

  preload(): void {
    this.failed = false;
    const y = this.scale.height / 2;
    this.add.rectangle(LEFT, y, BAR.width, BAR.height, COLOR.quiet).setOrigin(0, 0.5);
    const bar = this.add.rectangle(LEFT, y, 1, BAR.height, COLOR.text).setOrigin(0, 0.5);
    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      bar.width = Math.max(1, BAR.width * value);
    });
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, () => { this.failed = true; });
    loadArt(this);
  }

  create(): void {
    // It never fails, and it never takes longer than a few seconds.
    void loadFonts().then(() => {
      if (this.failed) return this.offerRetry();
      makeShadows(this.textures);
      warmUp(this);
      // It launches the intro and stays asleep below the menus.
      this.game.events.once(Phaser.Core.Events.POST_RENDER, () => this.scene.start('play'));
    });
  }

  /** Only the missing pictures are asked for again. */
  private offerRetry(): void {
    const y = this.scale.height / 2;
    line(this, y - 90, 'Some pictures did not load.', TEXT, 46);
    line(this, y + 60, 'Click to try again');
    const retry = (): void => { this.scene.restart(); };
    this.input.once('pointerdown', retry);
    this.input.once('pointerdownoutside', retry);
  }
}
