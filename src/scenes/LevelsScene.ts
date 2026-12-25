import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { winsToBeat } from '../board/ranking';
import { ownBest, type Race } from '../goals/race';
import { MAPS, levelTitle } from '../maps';
import { progress } from '../progress';
import { Button, PAD } from '../render/Button';
import { CARD, createLevelCard } from '../render/LevelCard';
import { drawLevelDetails } from '../render/LevelDetails';
import { Menu } from '../render/Menu';
import { LEFT, RIGHT, SECONDARY } from '../render/palette';
import { heading, line, openScreen } from '../render/screen';
import { ClickLock } from './ClickLock';
import { open, playScene, startRun } from './navigation';

const COLUMNS = 3;
const GAP = 8;
const TOP = 128;
const BOTTOM = 850;
const RACES: readonly { race: Race; text: string }[] = [
  { race: 'nobody', text: 'Nobody' }, { race: 'own', text: 'My best' }, { race: 'champion', text: 'Best here' },
];

/** All nine levels. Every one can be played at any time. A click chooses, a second one on the same level starts. */
export class LevelsScene extends Phaser.Scene {
  private cards!: Button[];
  private playButton!: Button;
  private races!: Button[];
  /** What the player asked for. On a level without that run it means nobody. */
  private wish: Race = 'nobody';
  private details: { destroy(): void }[] = [];
  /** The board's revision on screen. */
  private shown = 0;

  constructor(private readonly board: Board) {
    super('levels');
  }

  create(): void {
    const play = playScene(this);
    play.select(play.run.map.id, 'free');
    this.wish = 'nobody';
    this.details = [];
    const { isOpen: ready } = new ClickLock(this);
    openScreen(this);
    heading(this, 'Levels', 78);

    const menu = new Menu(this);
    // First in the list, so that Enter starts the chosen level.
    this.playButton = menu.add(new Button(this, LEFT, BOTTOM, 'Play', () => this.start(), { width: 440, ready }));
    this.cards = MAPS.map((map, i) => menu.add(createLevelCard(
      this,
      LEFT - PAD + (i % COLUMNS) * (CARD.w + GAP),
      TOP + Math.floor(i / COLUMNS) * (CARD.h + GAP),
      map, progress.current.best[map.id], () => this.choose(map.id), ready,
    )));
    const race = line(this, BOTTOM + 2, 'Race', SECONDARY, 30, 560);
    let x = race.x + race.width + 30;
    this.races = RACES.map(({ race: wish, text }) => {
      const button = menu.add(new Button(this, x, BOTTOM, text, () => {
        this.wish = wish;
        this.showChosen();
      }, { size: 36, height: 56, name: `race ${wish}`, ready }));
      x = button.right + GAP + PAD;
      return button;
    });
    menu.add(new Button(this, RIGHT, BOTTOM, 'Main menu', () => open(this, { key: 'menu' }), { align: 'right', ready }));
    this.showChosen();
    menu.selectFirst();
  }

  override update(): void {
    // Stored runs may arrive while the screen is open, for example right after loading.
    if (this.shown !== this.board.revision) this.showChosen();
  }

  private start(): void {
    startRun(this, undefined, this.race(this.wish) ? this.wish : 'nobody');
  }

  private choose(mapId: string): void {
    const play = playScene(this);
    if (play.run.map.id === mapId) return this.start();
    play.select(mapId);
    this.showChosen();
  }

  /** Whether there is somebody to race. */
  private race(race: Race): boolean {
    const { id } = playScene(this).run.map;
    const runs = this.board.runs(id);
    return race === 'nobody' || (race === 'own' ? ownBest(progress.current, id, runs) !== undefined : winsToBeat(runs).length > 0);
  }

  private showChosen(): void {
    this.shown = this.board.revision;
    const { map } = playScene(this).run;
    this.cards.forEach((card, i) => card.setMarked(MAPS[i] === map));
    this.playButton.setNote(levelTitle(map.id));
    const chosen = this.race(this.wish) ? this.wish : 'nobody';
    RACES.forEach(({ race }, i) => this.races[i]!.setDisabled(!this.race(race)).setMarked(race === chosen));
    for (const item of this.details) item.destroy();
    const { best, titles } = progress.current;
    this.details = drawLevelDetails(this, map, best[map.id], titles[map.id] ?? []);
  }
}
