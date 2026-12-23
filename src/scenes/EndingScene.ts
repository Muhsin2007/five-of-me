import Phaser from 'phaser';
import { audio } from '../audio';
import { settings } from '../settings';
import { Button } from '../render/Button';
import { portraitKey } from '../render/art';
import { label } from '../render/label';
import { COLOR } from '../render/palette';
import { ClickLock } from './ClickLock';
import { leaveTo, openFreePlay } from './navigation';

/** From left to right, by index. The first one stands in the middle, in front. */
const TEAM = [
  { index: 3, x: 270, size: 330 }, { index: 1, x: 520, size: 390 }, { index: 2, x: 1080, size: 390 },
  { index: 4, x: 1330, size: 330 }, { index: 0, x: 800, size: 470 },
] as const;
const GROUND = 640;
/** In ms: when the copies step out from behind the first one, and how long each of them takes. */
const STEP = { at: 300, every: 220, for: 380 } as const;

/** After the last level of the Challenge: the whole team, once more. */
export class EndingScene extends Phaser.Scene {
  private portraits: { image: Phaser.GameObjects.Image; index: number; x: number }[] = [];
  private start: number | null = null;

  constructor() {
    super('ending');
  }

  create(): void {
    const { width, height } = this.scale;
    const middle = width / 2;
    const { isOpen: ready } = new ClickLock(this);
    this.start = null;
    this.add.rectangle(middle, height / 2, width, height, COLOR.shade);
    label(this, middle, 90, 84, 'ALL NINE LEVELS WON').setName('title');
    label(this, middle, 172, 40, 'Five of you. One team.', '#ffe14a');
    this.portraits = TEAM.map(({ index, x, size }) => ({
      index, x, image: this.add.image(x, GROUND, portraitKey(index)).setOrigin(0.5, 0.96).setDisplaySize(size, size),
    }));
    this.draw(0);
    new Button(this, middle - 190, 800, 340, 84, 'Free Play', () => openFreePlay(this), { ready });
    new Button(this, middle + 190, 800, 340, 84, 'Main menu', () => leaveTo(this, 'menu'), {
      fill: COLOR.own, hover: COLOR.ownHover, ready,
    });
    audio.play('win');
  }

  override update(time: number): void {
    this.start ??= time;
    this.draw(time - this.start);
  }

  private draw(ms: number): void {
    for (const { image, index, x } of this.portraits) {
      if (index === 0) continue;
      const out = settings.reducedMotion ? 1 : Phaser.Math.Clamp((ms - STEP.at - STEP.every * (index - 1)) / STEP.for, 0, 1);
      const way = 1 - (1 - out) ** 3;
      const from = this.scale.width / 2;
      image.setX(from + (x - from) * way).setAlpha(Math.min(1, out * 3));
    }
  }
}
