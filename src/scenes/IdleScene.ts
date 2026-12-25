import Phaser from 'phaser';
import { IdleTimer } from '../booth/idle';
import { isBoothMode } from '../booth/boothMode';
import { loadDefaultMap } from '../booth/defaultMap';
import { forgetLastNick, loadLastNick } from '../booth/lastNick';
import { IDLE } from '../config';
import { progress } from '../progress';
import { NO_PROGRESS } from '../progress/progress';
import { label } from '../render/label';
import { COLOR, LEFT, SECONDARY, TEXT } from '../render/palette';
import { open, playScene } from './navigation';
import type { ReplayScene } from './ReplayScene';

/** Longer gaps are not idle time: the tab was hidden or the computer slept. */
const MAX_GAP_MS = 1000;
const EVENTS = ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown'] as const;

/**
 * Lies above all other screens for as long as the page is open. When nobody
 * has touched the game for a while, it warns and then returns to the main menu
 * for the next visitor. Whatever was going on is dropped without saving it.
 */
export class IdleScene extends Phaser.Scene {
  private readonly timer = new IdleTimer();
  /** The screen that the time is measured for. */
  private watched = '';
  private limit: number | null = null;
  private lastTime = 0;
  private lastAt = '';
  private warning!: Phaser.GameObjects.Container;
  private seconds!: Phaser.GameObjects.Text;

  constructor() {
    super('idle');
  }

  /** The number on the screen, or null. */
  get countdown(): number | null {
    return this.warning?.visible ? this.timer.secondsLeft : null;
  }

  create(): void {
    const { width, height } = this.scale;
    const middle = width / 2;
    this.seconds = label(this, LEFT, height / 2 + 45, 46, '', SECONDARY).setName('idle');
    this.warning = this.add.container(0, 0, [
      this.add.rectangle(middle, height / 2, width, 260, COLOR.background, 0.94),
      label(this, LEFT, height / 2 - 40, 84, 'Still there?', TEXT, 0, 700),
      this.seconds,
    ]).setVisible(false);
    this.lastTime = performance.now();
    // Before the game itself, and wherever on the page it happens.
    for (const type of EVENTS) window.addEventListener(type, this.onInput, { capture: true, passive: true });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const type of EVENTS) window.removeEventListener(type, this.onInput, { capture: true });
    });
  }

  /** Somebody is there. */
  touch(): void {
    this.timer.input();
    // What has passed of the present frame lies before the input and does not count.
    this.lastTime = performance.now();
  }

  override update(): void {
    const now = performance.now();
    const elapsed = now - this.lastTime;
    this.lastTime = now;

    const screen = this.screen();
    const key = screen?.scene.key ?? 'play';
    const limit = this.limitOf(key);
    if (key !== this.watched || limit !== this.limit) {
      this.watched = key;
      this.limit = limit;
      this.timer.setLimit(limit);
    } else if (this.timer.advance(Math.min(elapsed, MAX_GAP_MS))) this.goHome(key, screen);

    // The main menu and the run it shows have nowhere to return to.
    const left = key === 'menu' || key === 'attract' ? null : this.timer.secondsLeft;
    this.warning.setVisible(left !== null);
    if (left !== null) this.seconds.setText(`Back to the main menu in ${left}`);
  }

  private readonly onInput = (event: Event): void => {
    if (event.type === 'pointermove') {
      // Browsers also report a move when only the page has changed under a resting mouse.
      const { clientX, clientY } = event as PointerEvent;
      const at = `${clientX} ${clientY}`;
      if (at === this.lastAt) return;
      this.lastAt = at;
    }
    this.touch();
    const screen = this.screen();
    if (screen?.scene.key === 'attract') open(screen, { key: 'menu' });
  };

  /** The open screen above the game, or null while a run is on. */
  private screen(): Phaser.Scene | null {
    return this.scene.manager.getScenes(true).filter((scene) => scene !== this && scene.scene.key !== 'play').at(-1) ?? null;
  }

  private limitOf(key: string): number | null {
    switch (key) {
      case 'intro': return null;
      case 'play': return IDLE.playMs;
      case 'menu': return IDLE.demoMs;
      // Together with the time in the menu, everything is ready for a new visitor after staffMs.
      case 'attract': return IDLE.staffMs - IDLE.demoMs;
      case 'admin': return IDLE.staffMs;
      // Watching needs no input. It ends by itself, unless the recording cannot be played.
      case 'replay': return (this.scene.get('replay') as ReplayScene).run ? null : IDLE.screenMs;
      // Opened by a friend at home, who may need more time than a visitor.
      case 'invite': return isBoothMode() ? IDLE.screenMs : null;
      // The player goes to a messenger and comes back. There is no such screen at a booth.
      case 'share': return IDLE.staffMs;
      default: return IDLE.screenMs;
    }
  }

  private goHome(key: string, screen: Phaser.Scene | null): void {
    if (key === 'menu') {
      open(screen!, { key: 'attract' });
      return;
    }
    const play = playScene(this);
    const startOver = isBoothMode() && (progress.current !== NO_PROGRESS || loadLastNick() !== '');
    if (startOver) {
      progress.reset();
      forgetLastNick();
    }
    play.freeLevel = loadDefaultMap();
    if (key === 'attract' && !startOver) {
      this.timer.input();
      return;
    }
    play.abandon();
    if (screen) open(screen, { key: 'menu' });
    else this.scene.launch('menu');
  }
}
