import Phaser from 'phaser';
import { audio } from '../audio';
import type { Board } from '../board/Board';
import { compareRuns, playedOn } from '../board/ranking';
import { describeResult } from '../board/text';
import { dayOf, levelOfDay } from '../goals/day';
import { MAPS, levelTitle } from '../maps';
import { progress } from '../progress';
import { countWon, currentLevel } from '../progress/progress';
import { applyWaitingUpdate } from '../pwa';
import { Menu } from '../render/Menu';
import { fitText } from '../render/fit';
import { TEXT } from '../render/palette';
import { line } from '../render/screen';
import { drawTitle, drawTitlePicture } from '../render/TitleArt';
import { open, openLevels, playScene, startDaily, startRun, type BoardData, type SettingsData } from './navigation';

/** Holding the bottom left corner this long opens the admin screen. */
const HOLD_MS = 3000;
const CORNER = 110;
const CAPTION_WIDTH = 480;

/** The main menu. The IdleScene opens the best run of the day when nobody touches it. */
export class MenuScene extends Phaser.Scene {
  private title!: Phaser.GameObjects.Text;
  private caption!: Phaser.GameObjects.Text;
  private shown = 0;
  /** When the admin corner was pressed, or null. */
  private heldSince: number | null = null;

  constructor(private readonly board: Board) {
    super('menu');
  }

  create(): void {
    this.heldSince = null;
    const { current } = progress;
    const level = currentLevel(current).id;
    playScene(this).select(level, 'challenge');
    this.input.setDefaultCursor('default');
    audio.setMusic(0);

    drawTitlePicture(this);
    drawTitle(this);
    const menu = new Menu(this);
    menu.list(this, [
      { text: 'Play', note: levelTitle(level), onClick: () => startRun(this) },
      { text: 'Today\'s level', note: levelOfDay(dayOf(Date.now())).name, onClick: () => startDaily(this) },
      { text: 'Levels', note: `${countWon(current)} of ${MAPS.length} won`, onClick: () => openLevels(this) },
      { text: 'Leaderboard', onClick: () => open(this, { key: 'board', data: { mapId: level, ownId: null } satisfies BoardData }) },
      { text: 'Settings', onClick: () => open(this, { key: 'settings', data: { back: 'menu' } satisfies SettingsData }) },
    ], { y: 425 });
    menu.selectFirst();

    this.title = line(this, 815, 'Best today on this level', undefined, 24);
    this.caption = line(this, 848, '', TEXT, 28).setName('caption');
    this.connectCorner();
    this.showBest();
  }

  override update(): void {
    if (this.heldSince !== null && performance.now() - this.heldSince >= HOLD_MS) {
      open(this, { key: 'admin' });
      return;
    }
    // Only here, where nobody is playing.
    applyWaitingUpdate();
    // Stored runs arrive a moment after the page has loaded.
    if (this.shown !== this.board.revision) this.showBest();
  }

  /** The best run of today on the player's current level, or nothing. */
  private showBest(): void {
    this.shown = this.board.revision;
    const { map } = playScene(this).run;
    const [best] = playedOn(this.board.runs(map.id), Date.now()).sort(compareRuns);
    this.title.setVisible(best !== undefined);
    const result = best ? `, ${describeResult(best, map.guards.length).replace('Lost', 'lost')}` : '';
    // A long nick gets shorter, the result does not.
    this.caption.setText(result);
    const room = CAPTION_WIDTH - this.caption.width;
    this.caption.setText(best?.nick ?? '');
    fitText(this.caption, room);
    this.caption.setText(this.caption.text + result);
  }

  /** For the staff of the booth. Nothing on the screen gives it away. */
  private connectCorner(): void {
    this.input.on('pointerdown', ({ x, y }: Phaser.Input.Pointer) => {
      if (inCorner(x, y, this.scale.height)) this.heldSince = performance.now();
    });
    this.input.on('pointermove', ({ x, y }: Phaser.Input.Pointer) => {
      if (!inCorner(x, y, this.scale.height)) this.heldSince = null;
    });
    for (const type of ['pointerup', 'pointerupoutside', 'gameout']) {
      this.input.on(type, () => { this.heldSince = null; });
    }
  }
}

function inCorner(x: number, y: number, height: number): boolean {
  return x <= CORNER && y >= height - CORNER;
}
