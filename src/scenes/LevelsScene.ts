import Phaser from 'phaser';
import { MAPS } from '../maps';
import { currentLevel, isUnlocked } from '../progress/progress';
import { progress } from '../progress';
import { Button } from '../render/Button';
import { CARD, LevelCard } from '../render/LevelCard';
import { COLOR } from '../render/palette';
import { ClickLock } from './ClickLock';
import { open, playScene, startRun, type Mode } from './navigation';

const COLUMNS = 3;
const GAP = 16;
const FIRST_ROW = 226;
const MODES: readonly { mode: Mode; text: string }[] = [
  { mode: 'challenge', text: 'Challenge' },
  { mode: 'free', text: 'Free Play' },
];

/** All levels of the mode that is on. A click selects a level, one more click starts it. */
export class LevelsScene extends Phaser.Scene {
  private lock!: ClickLock;
  /** Everything that depends on the mode and the level. Replaced as a whole. */
  private content: { destroy(): void }[] = [];

  constructor() {
    super('levels');
  }

  create(): void {
    const { width, height } = this.scale;
    const middle = width / 2;
    this.lock = new ClickLock(this);
    this.content = [];
    const { isOpen: ready } = this.lock;
    this.add.rectangle(middle, height / 2, width, height, COLOR.shade);
    new Button(this, middle - 190, 846, 340, 76, 'Main menu', () => open(this, { key: 'menu' }), { ready });
    new Button(this, middle + 190, 846, 340, 76, 'Play', () => startRun(this), {
      fill: COLOR.own, hover: COLOR.ownHover, ready,
    });
    this.show();
  }

  private show(): void {
    const play = playScene(this);
    const middle = this.scale.width / 2;
    const { isOpen: ready } = this.lock;
    this.content.forEach((item) => item.destroy());
    this.content = MODES.map(({ mode, text }, i) =>
      new Button(this, middle + (i - 0.5) * 380, 60, 340, 72, text, () => this.switchTo(mode), {
        ready, fill: play.mode === mode ? COLOR.buttonHover : COLOR.row,
      }));
    MAPS.forEach((map, i) => {
      const x = middle + ((i % COLUMNS) - (COLUMNS - 1) / 2) * (CARD.w + GAP);
      const y = FIRST_ROW + Math.floor(i / COLUMNS) * (CARD.h + GAP);
      this.content.push(new LevelCard(this, x, y, map, () => this.pick(map.id), {
        ready,
        locked: play.mode === 'challenge' && !isUnlocked(progress.current, map.id),
        chosen: play.run.map === map,
        best: progress.current.best[map.id],
      }));
    });
  }

  private pick(mapId: string): void {
    const play = playScene(this);
    if (play.run.map.id === mapId) return startRun(this);
    play.select(mapId);
    this.show();
  }

  private switchTo(mode: Mode): void {
    const play = playScene(this);
    if (play.mode === mode) return;
    play.select(mode === 'free' ? play.freeLevel : currentLevel(progress.current).id, mode);
    this.show();
  }
}
