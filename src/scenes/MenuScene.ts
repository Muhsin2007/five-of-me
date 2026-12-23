import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { runsToShow } from '../board/ranking';
import { describeResult } from '../board/text';
import type { Run } from '../board/types';
import { FLOW, isTuned } from '../config';
import { Button } from '../render/Button';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { COLOR } from '../render/palette';
import { Playback } from '../render/Playback';
import { INTRO_MS, TitleArt } from '../render/TitleArt';
import { audio } from '../audio';
import { applyWaitingUpdate } from '../pwa';
import { open, playScene, startRun, type BoardData, type SettingsData } from './navigation';

/** Break between two showings of the run behind the menu. */
const REPEAT_MS = 1500;
/** Everything of the menu is above the playback, whose layers end below this. */
const DEPTH = 10;
const FIRST_BUTTON = 420;
const BUTTON_STEP = 98;
/** Holding the bottom left corner this long opens the admin screen. */
const HOLD_MS = 3000;
const CORNER = 110;

interface Entry {
  readonly text: string;
  readonly onClick: () => void;
}

/** The main menu. Behind it the best run of the day on the selected map is played, dimmed. */
export class MenuScene extends Phaser.Scene {
  private playback: Playback | null = null;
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
    const { width, height } = this.scale;
    const middle = width / 2;
    const play = playScene(this);
    this.input.setDefaultCursor('default');
    audio.setMusic(0);

    // ARTWORK (M5): the background of the menu. The playback lies below this shade.
    this.add.rectangle(middle, height / 2, width, height, COLOR.shade, 0.72).setDepth(DEPTH);
    // ARTWORK (M5): figures and name.
    new TitleArt(this, middle, DEPTH + 1).draw(INTRO_MS);
    label(this, middle, 318, 40, 'You are the whole team.', '#c4cbdb').setDepth(DEPTH + 1);

    // A new screen, for example the levels of M5, is one more entry.
    const entries: Entry[] = [
      { text: 'Play', onClick: () => startRun(this) },
      { text: 'Maps', onClick: () => open(this, { key: 'maps' }) },
      { text: 'Leaderboard', onClick: () => open(this, { key: 'board', data: this.boardData() }) },
      { text: 'Settings', onClick: () => open(this, { key: 'settings', data: { back: 'menu' } satisfies SettingsData }) },
    ];
    entries.forEach(({ text, onClick }, i) => {
      new Button(this, middle, FIRST_BUTTON + i * BUTTON_STEP, 420, 82, text, onClick,
        i === 0 ? { fill: COLOR.own, hover: COLOR.ownHover, size: 46 } : {});
    });

    label(this, width - 30, height - 34, 28, `Map: ${play.run.map.name}`, '#c4cbdb', 1).setDepth(DEPTH + 1).setName('map');
    this.caption = label(this, middle, height - 34, 28, '', '#c4cbdb').setDepth(DEPTH + 1).setName('caption');
    this.demo = label(this, middle, height - 74, 28, 'DEMO', '#ffe14a').setDepth(DEPTH + 1).setVisible(false);
    this.connectCorner();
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
    for (const run of runs) {
      if (this.tryShow(run)) break;
    }
  }

  private tryShow(run: Run): boolean {
    try {
      this.playback = new Playback(this, run);
    } catch (error) {
      console.warn('A stored run cannot be played.', error);
      return false;
    }
    const result = describeResult(run, this.playback.run.map.guards.length);
    this.caption.setText(`${run.source === 'demo' ? '' : 'Best today: '}${run.nick}, ${result}`);
    fitText(this.caption, 760);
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
