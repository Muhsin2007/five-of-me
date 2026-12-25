import Phaser from 'phaser';
import { MAPS, levelTitle } from '../maps';
import { progress } from '../progress';
import { Button, PAD } from '../render/Button';
import { CARD, createLevelCard } from '../render/LevelCard';
import { Menu } from '../render/Menu';
import { LEFT, RIGHT } from '../render/palette';
import { heading, openScreen } from '../render/screen';
import { ClickLock } from './ClickLock';
import { open, playScene, startRun } from './navigation';

const COLUMNS = 3;
const GAP = 8;
const TOP = 138;

/** All nine levels. Every one can be played at any time. A click chooses, a second one on the same level starts. */
export class LevelsScene extends Phaser.Scene {
  private cards!: Button[];
  private playButton!: Button;

  constructor() {
    super('levels');
  }

  create(): void {
    const play = playScene(this);
    play.select(play.run.map.id, 'free');
    const { isOpen: ready } = new ClickLock(this);
    openScreen(this);
    heading(this, 'Levels', 78);

    const menu = new Menu(this);
    // First in the list, so that Enter starts the chosen level.
    this.playButton = menu.add(new Button(this, LEFT, 842, 'Play', () => startRun(this), { width: 540, ready }));
    this.cards = MAPS.map((map, i) => menu.add(createLevelCard(
      this,
      LEFT - PAD + (i % COLUMNS) * (CARD.w + GAP),
      TOP + Math.floor(i / COLUMNS) * (CARD.h + GAP),
      map, progress.current.best[map.id], () => this.choose(map.id), ready,
    )));
    menu.add(new Button(this, RIGHT, 842, 'Main menu', () => open(this, { key: 'menu' }), { align: 'right', ready }));
    this.showChosen();
    menu.selectFirst();
  }

  private choose(mapId: string): void {
    const play = playScene(this);
    if (play.run.map.id === mapId) return startRun(this);
    play.select(mapId);
    this.showChosen();
  }

  private showChosen(): void {
    const { map } = playScene(this).run;
    this.cards.forEach((card, i) => card.setMarked(MAPS[i] === map));
    this.playButton.setNote(levelTitle(map.id));
  }
}
