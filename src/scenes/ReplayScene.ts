import Phaser from 'phaser';
import { audio, hearTick } from '../audio';
import { resultOf } from '../board/record';
import { describeResult } from '../board/text';
import { FLOW, isTuned } from '../config';
import { Button } from '../render/Button';
import { Hud } from '../render/Hud';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { COLOR, DEPTH } from '../render/palette';
import { Playback } from '../render/Playback';
import type { RunState } from '../sim/run';
import { ClickLock } from './ClickLock';
import { leaveTo, open, startRun, type Destination, type ReplayData } from './navigation';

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
    this.add.rectangle(width / 2, height / 2, width, height, COLOR.shade).setDepth(DEPTH.floor - 1);
    this.hud = new Hud(this, width, height);
    this.input.setDefaultCursor('default');
    this.input.on('pointerdown', this.onClick, this);
    this.input.on('pointerdownoutside', this.onClick, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => audio.silenceGame());

    const options = { ready: this.lock.isOpen, size: 26, fill: COLOR.row };
    new Button(this, 130, height - 38, 220, 52, 'Main menu', () => { finished?.save(); leaveTo(this, 'menu'); }, options);
    new Button(this, width - 130, height - 38, 220, 52, 'Play again', () => { finished?.save(); startRun(this, record.mapId); }, options);

    try {
      this.playback = new Playback(this, record, { trails: true });
      const text = label(this, width / 2 - 20, 868, 30, caption, undefined, 1).setDepth(DEPTH.hud);
      fitText(text, 500);
      label(this, width / 2 + 20, 868, 30, 'click to skip', '#c4cbdb', 0).setDepth(DEPTH.hud);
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

    const running = !playback.run.finished;
    playback.update(delta, hearTick);
    const { run } = playback;
    this.hud.update(run, false);
    if (!run.finished) return;
    // A light shade: the routes are the point of this picture.
    if (running) this.hud.showOverlay(describeResult(resultOf(run), run.map.guards.length), '', 0.3);
    this.endedMs += delta;
    if (this.endedMs >= RESULT_MS) this.leave();
  }

  /** Shows why there is no replay. Changed numbers explain it better than the recording does. */
  private refuse(reason: string): void {
    this.playback = null;
    this.hud.showOverlay(isTuned() ? 'Replays need the default values' : reason, 'Click to go back', 0.8);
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
