import Phaser from 'phaser';
import { loadArt, makeShadows } from '../render/art';
import { label } from '../render/label';
import { COLOR, memberColor } from '../render/palette';

const BAR = { width: 520, height: 16 } as const;

/** Loads all pictures before anything else appears. The bar is the only thing drawn without them. */
export class LoadingScene extends Phaser.Scene {
  private failed = false;

  constructor() {
    super('loading');
  }

  preload(): void {
    this.failed = false;
    const x = (this.scale.width - BAR.width) / 2;
    const y = this.scale.height / 2;
    this.add.rectangle(x, y, BAR.width, BAR.height, COLOR.row).setOrigin(0, 0.5);
    const bar = this.add.rectangle(x, y, 1, BAR.height, memberColor(0)).setOrigin(0, 0.5);
    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      bar.width = Math.max(1, BAR.width * value);
    });
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, () => { this.failed = true; });
    loadArt(this);
  }

  create(): void {
    if (this.failed) {
      this.offerRetry();
      return;
    }
    makeShadows(this.textures);
    // It launches the intro and stays asleep below the menus.
    this.scene.start('play');
  }

  /** Only the missing pictures are asked for again. */
  private offerRetry(): void {
    const { width, height } = this.scale;
    label(this, width / 2, height / 2 - 70, 40, 'Some pictures did not load.');
    label(this, width / 2, height / 2 + 70, 32, 'Click to try again', '#c4cbdb');
    const retry = (): void => { this.scene.restart(); };
    this.input.once('pointerdown', retry);
    this.input.once('pointerdownoutside', retry);
  }
}
