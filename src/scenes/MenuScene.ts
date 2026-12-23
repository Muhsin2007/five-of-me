import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { runsToShow } from '../board/ranking';
import { describeResult } from '../board/text';
import type { Run } from '../board/types';
import { FLOW, isTuned } from '../config';
import { levelNumber } from '../maps';
import { progress } from '../progress';
import { currentLevel } from '../progress/progress';
import { Button } from '../render/Button';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { COLOR, memberColor } from '../render/palette';
import { Playback } from '../render/Playback';
import { TitleArt } from '../render/TitleArt';
import { audio } from '../audio';
import { applyWaitingUpdate } from '../pwa';
import { open, openFreePlay, playScene, startRun, type BoardData, type SettingsData } from './navigation';

/** Break between two showings of the run in the small window. */
const REPEAT_MS = 1500;
/** Everything of the menu is above the playback, whose layers end below this. */
const DEPTH = 10;
/** The left part of the title picture is empty. */
const COLUMN = 300;
const FIRST_BUTTON = 402;
const BUTTON_STEP = 98;
/** Holding the bottom left corner this long opens the admin screen. */
const HOLD_MS = 3000;
const CORNER = 110;
/** The small window with the best run, in the empty corner below the robots. */
const WINDOW = { x: 1260, y: 700, width: 320, height: 180 } as const;

interface Entry {
  readonly text: string;
  readonly onClick: () => void;
}

/** The main menu. A small window plays the best run of the day on the player's current level. */
export class MenuScene extends Phaser.Scene {
  private playback: Playback | null = null;
  /** Shows only the playback, and the main camera shows everything else. */
  private window!: Phaser.Cameras.Scene2D.Camera;
  private frame!: Phaser.GameObjects.Rectangle;
  private caption!: Phaser.GameObjects.Text;
  private demo!: Phaser.GameObjects.Text;
  private shown = 0;
  private lastTime: number | null = null;
  private endedMs = 0;
  /** When the admin corner was pressed, or null. */
  private heldSince: number | null = null;

  constructor(private readonly board: Board) {
    super('menu');
  }

  create(): void {
    this.playback = null;
    this.lastTime = null;
    this.heldSince = null;
    const play = playScene(this);
    play.select(currentLevel(progress.current).id, 'challenge');
    this.input.setDefaultCursor('default');
    audio.setMusic(0);

    new TitleArt(this, DEPTH);
    label(this, COLUMN, 318, 34, 'You are the whole team.', '#c4cbdb').setDepth(DEPTH + 1);

    const entries: Entry[] = [
      { text: 'Play', onClick: () => startRun(this) },
      { text: 'Free Play', onClick: () => openFreePlay(this) },
      { text: 'Leaderboard', onClick: () => open(this, { key: 'board', data: this.boardData() }) },
      { text: 'Settings', onClick: () => open(this, { key: 'settings', data: { back: 'menu' } satisfies SettingsData }) },
    ];
    entries.forEach(({ text, onClick }, i) => {
      new Button(this, COLUMN, FIRST_BUTTON + i * BUTTON_STEP, 420, 82, text, onClick,
        i === 0 ? { fill: COLOR.own, hover: COLOR.ownHover, size: 46 } : {});
    });

    // Beside the window, from its lower edge upwards.
    const beside = WINDOW.x - 20;
    const bottom = WINDOW.y + WINDOW.height - 16;
    label(this, beside, bottom, 26, `Level ${levelNumber(play.run.map.id)}: ${play.run.map.name}`, '#c4cbdb', 1).setDepth(DEPTH + 1).setName('level');
    this.caption = label(this, beside, bottom - 38, 26, '', '#c4cbdb', 1).setDepth(DEPTH + 1).setName('caption');
    this.demo = label(this, beside, bottom - 76, 26, 'DEMO', '#ffe14a', 1).setDepth(DEPTH + 1).setVisible(false);
    this.connectCorner();
    this.openWindow(play.run.map.width, play.run.map.height);
    this.showBest();
  }

  override update(time: number): void {
    const delta = this.lastTime === null ? 0 : Math.min(Math.max(time - this.lastTime, 0), FLOW.maxFrameMs);
    this.lastTime = time;
    if (this.heldSince !== null && performance.now() - this.heldSince >= HOLD_MS) {
      open(this, { key: 'admin' });
      return;
    }
    // Only here, where nobody is playing.
    applyWaitingUpdate();
    // Stored runs arrive a moment after the page has loaded.
    if (this.shown !== this.board.revision) this.showBest();
    const { playback } = this;
    if (!playback || isTuned()) return;
    playback.update(delta);
    if (!playback.run.finished) return;
    this.endedMs += delta;
    if (this.endedMs < REPEAT_MS) return;
    this.endedMs = 0;
    playback.restart();
  }

  private boardData(): BoardData {
    return { mapId: playScene(this).run.map.id, ownId: null };
  }

  private showBest(): void {
    this.shown = this.board.revision;
    const runs = runsToShow(this.board.runs(playScene(this).run.map.id), Date.now());
    const old = this.playback;
    if (old && old.record.id === runs[0]?.id) return;
    old?.destroy();
    this.playback = null;
    this.endedMs = 0;
    this.window.setVisible(false);
    this.frame.setVisible(false);
    for (const run of runs) {
      if (this.tryShow(run)) break;
    }
  }

  /** Call when everything of the menu exists. */
  private openWindow(mapWidth: number, mapHeight: number): void {
    const { x, y, width, height } = WINDOW;
    this.frame = this.add.rectangle(x + width / 2, y + height / 2, width + 6, height + 6).setDepth(DEPTH)
      .setStrokeStyle(3, memberColor(0), 0.8);
    this.window = this.cameras.add(x, y, width, height).setZoom(width / mapWidth).centerOn(mapWidth / 2, mapHeight / 2);
    this.window.ignore(this.children.list);
  }

  private tryShow(run: Run): boolean {
    const menu = new Set(this.children.list);
    try {
      this.playback = new Playback(this, run);
    } catch (error) {
      console.warn('A stored run cannot be played.', error);
      return false;
    }
    this.cameras.main.ignore(this.children.list.filter((object) => !menu.has(object)));
    this.window.setVisible(true);
    this.frame.setVisible(true);
    const result = describeResult(run, this.playback.run.map.guards.length);
    this.caption.setText(`${run.source === 'demo' ? '' : 'Best today: '}${run.nick}, ${result}`);
    fitText(this.caption, 640);
    this.demo.setVisible(run.source === 'demo');
    return true;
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
