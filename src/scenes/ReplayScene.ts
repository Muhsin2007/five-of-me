import Phaser from 'phaser';
import { audio, hearTick } from '../audio';
import { describeResult } from '../board/text';
import { FLOW, isTuned } from '../config';
import { Button, type ButtonOptions } from '../render/Button';
import { Hud } from '../render/Hud';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { Menu } from '../render/Menu';
import { DARK, DEPTH, SECONDARY, TEXT } from '../render/palette';
import { Playback } from '../render/Playback';
import type { RunState } from '../sim/run';
import { ClickLock } from './ClickLock';
import { leaveTo, onRestartKey, open, playAgain, type Destination, type ReplayData } from './navigation';

/** How long the result stays on screen before the next one. */
const RESULT_MS = 1800;

/**
 * Plays the last round of a run at normal speed, with the routes of all members.
 * Shown after a win and from the leaderboard. Any click beside the buttons skips it.
 */
export class ReplayScene extends Phaser.Scene {
  private playback: Playback | null = null;
  private hud!: Hud;
  private lastTime: number | null = null;
  private endedMs = 0;
  private next!: Destination;
  private lock!: ClickLock;

  constructor() {
    super('replay');
  }

  /** The run being played, or null if the recording cannot be played. */
  get run(): RunState | null {
    return this.playback?.run ?? null;
  }

  create({ run: record, next, caption, finished }: ReplayData): void {
    this.next = next;
    this.lock = new ClickLock(this);
    this.playback = null;
    this.lastTime = null;
    this.endedMs = 0;
    const { width, height } = this.scale;
    this.hud = new Hud(this, width, height);
    this.input.setDefaultCursor('default');
    this.input.on('pointerdown', this.onClick, this);
    this.input.on('pointerdownoutside', this.onClick, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => audio.silenceGame());

    const y = height - 41;
    const options: ButtonOptions = { ready: this.lock.isOpen, size: 32, height: 56, outlined: true, align: 'right' };
    const again = (): void => { finished?.save(); playAgain(this, record.mapId); };
    if (finished) onRestartKey(this, again);
    const menu = new Menu(this);
    menu.add(new Button(this, width - 28, y, 'Main menu', () => { finished?.save(); leaveTo(this, 'menu'); }, options));
    menu.add(new Button(this, width - 190, y, 'Play again', again, options));

    try {
      this.playback = new Playback(this, record, { trails: true });
      const text = label(this, 28, y, 32, caption, TEXT, 0, 600);
      fitText(text, 420);
      const result = label(this, text.x + text.width + 24, y, 32,
        describeResult(record, this.playback.run.map.guards.length), SECONDARY, 0, 600);
      const skip = label(this, result.x + result.width + 24, y, 32, 'Click to skip', SECONDARY, 0, 600);
      for (const item of [text, result, skip]) item.setStroke(DARK, 4).setDepth(DEPTH.hud);
    } catch (error) {
      console.warn('The recording cannot be played.', error);
      this.refuse('This recording is damaged');
    }
  }

  override update(time: number): void {
    // The recorded inputs only fit the shipped numbers.
    if (this.playback && isTuned()) this.refuse('This recording is damaged');
    const { playback } = this;
    if (!playback) return;
    const delta = this.lastTime === null ? 0 : Math.min(Math.max(time - this.lastTime, 0), FLOW.maxFrameMs);
    this.lastTime = time;

    playback.update(delta, hearTick);
    const { run } = playback;
    this.hud.update(run, false);
    if (!run.finished) return;
    // The last picture stays for a moment: the routes are the point of it.
    this.endedMs += delta;
    if (this.endedMs >= RESULT_MS) this.leave();
  }

  /** Shows why there is no replay. Changed numbers explain it better than the recording does. */
  private refuse(reason: string): void {
    this.playback = null;
    this.hud.showMessage(isTuned() ? 'Replays need the default values' : reason, 'Click to go back');
  }

  private onClick(_pointer: Phaser.Input.Pointer, over?: unknown): void {
    // Phaser passes a list of objects, or the DOM element for a click on the bars.
    const onButton = Array.isArray(over) && over.length > 0;
    if (!onButton && this.lock.isOpen()) this.leave();
  }

  private leave(): void {
    open(this, this.next);
  }
}
