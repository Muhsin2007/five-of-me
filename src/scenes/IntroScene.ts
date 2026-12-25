import Phaser from 'phaser';
import { COLOR } from '../render/palette';
import { drawTitle, drawTitlePicture } from '../render/TitleArt';
import { hasInvitation } from '../share/invitation';

/** In ms: the wall is dark, the light comes on, the title follows, and the menu takes over. */
const LIGHT = { at: 350, for: 150 } as const;
const TITLE_AT = 1000;
const END = 1700;

/** Plays once, when the page has loaded. Any click or key skips it. */
export class IntroScene extends Phaser.Scene {
  private picture!: Phaser.GameObjects.Image;
  private title!: Phaser.GameObjects.Text;
  /** Time of the first frame. */
  private start: number | null = null;

  constructor() {
    super('intro');
  }

  create(): void {
    const { width, height } = this.scale;
    this.start = null;
    this.add.rectangle(width / 2, height / 2, width, height, COLOR.background);
    this.picture = drawTitlePicture(this).setAlpha(0);
    this.title = drawTitle(this).setVisible(false);
    const skip = (): void => this.leave();
    this.input.on('pointerdown', skip);
    this.input.on('pointerdownoutside', skip);
    this.input.keyboard?.on('keydown', skip);
  }

  override update(time: number): void {
    this.start ??= time;
    // Real time, so that a slow computer drops frames and does not make it longer.
    const ms = time - this.start;
    this.picture.setAlpha(Phaser.Math.Clamp((ms - LIGHT.at) / LIGHT.for, 0, 1));
    this.title.setVisible(ms >= TITLE_AT);
    if (ms >= END) this.leave();
  }

  /** Whoever comes with the link of a friend sees the challenge first. */
  private leave(): void {
    this.scene.start(hasInvitation() ? 'invite' : 'menu');
  }
}
