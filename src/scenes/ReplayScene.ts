import Phaser from 'phaser';
import { decodeRun, resultOf, verifyRun } from '../board/record';
import { describeResult } from '../board/text';
import { FLOW, isTuned } from '../config';
import { getMap } from '../maps';
import { Effects } from '../render/Effects';
import { Hud } from '../render/Hud';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { DEPTH } from '../render/palette';
import { Poses } from '../render/poses';
import { WorldView } from '../render/WorldView';
import { openLastRound, stepRecorded } from '../replay/resimulate';
import { liveIndex, type RunState } from '../sim/run';
import type { Input } from '../sim/types';
import { FixedClock } from './clock';
import { ClickLock } from './ClickLock';
import type { BoardData, ReplayData } from './navigation';

/** How long the result stays on screen before the board comes back. */
const RESULT_MS = 1800;

/** Plays the last round of a stored run at normal speed. Any click returns to the board. */
export class ReplayScene extends Phaser.Scene {
  /** The run being played, or null if the recording cannot be played. */
  run: RunState | null = null;

  private lastRound: Input[] = [];
  private clock = new FixedClock();
  private poses!: Poses;
  private world!: WorldView;
  private effects!: Effects;
  private hud!: Hud;
  private lastTime: number | null = null;
  private endedMs = 0;
  private back!: BoardData;
  private lock!: ClickLock;

  constructor() {
    super('replay');
  }

  create({ run: record, back }: ReplayData): void {
    this.back = back;
    this.lock = new ClickLock(this);
    this.run = null;
    this.clock = new FixedClock();
    this.lastTime = null;
    this.endedMs = 0;
    const map = getMap(record.mapId);
    this.world = new WorldView(this, map);
    this.effects = new Effects(this);
    this.hud = new Hud(this, map.width, map.height);
    this.input.setDefaultCursor('default');
    this.input.on('pointerdown', this.onClick, this);
    this.input.on('pointerdownoutside', this.onClick, this);

    try {
      // Storage may have changed since the run was saved.
      verifyRun(record);
      const rounds = decodeRun(record);
      this.lastRound = rounds[rounds.length - 1]!;
      this.run = openLastRound(map, rounds);
      this.poses = new Poses(this.run.sim);
      const nick = label(this, map.width / 2 - 20, 868, 30, `REPLAY  ${record.nick}`, undefined, 1).setDepth(DEPTH.hud);
      fitText(nick, 700);
      label(this, map.width / 2 + 20, 868, 30, 'click to skip', '#c4cbdb', 0).setDepth(DEPTH.hud);
    } catch (error) {
      console.warn('The recording cannot be played.', error);
      this.refuse('This recording is damaged');
    }
  }

  override update(time: number): void {
    // The recorded inputs only fit the shipped numbers.
    if (this.run && isTuned()) this.refuse('This recording is damaged');
    const { run } = this;
    if (!run) return;
    const delta = this.lastTime === null ? 0 : Math.min(Math.max(time - this.lastTime, 0), FLOW.maxFrameMs);
    this.lastTime = time;

    if (run.finished) {
      this.endedMs += delta;
      if (this.endedMs >= RESULT_MS) return this.leave();
    } else {
      this.simulate(run, delta);
    }
    const alpha = run.finished ? 1 : this.clock.alpha;
    this.poses.blend(run.sim, alpha);
    this.world.draw(run.sim, this.poses, liveIndex(run), null);
    this.effects.draw(delta, run.sim, this.poses, alpha);
    this.hud.update(run, false);
  }

  private simulate(run: RunState, delta: number): void {
    const ticks = this.clock.advance(delta);
    for (let i = 0; i < ticks && !run.finished; i++) {
      this.poses.remember(run.sim);
      stepRecorded(run, this.lastRound);
      this.effects.add(run.sim.events);
    }
    if (run.finished) this.hud.showOverlay(describeResult(resultOf(run), run.map.guards.length), '', 0.5);
  }

  /** Shows why there is no replay. Changed numbers explain it better than the recording does. */
  private refuse(reason: string): void {
    this.run = null;
    this.hud.showOverlay(isTuned() ? 'Replays need the default values' : reason, 'Click to go back', 0.8);
  }

  private onClick(): void {
    if (this.lock.isOpen()) this.leave();
  }

  private leave(): void {
    this.scene.start('board', this.back);
  }
}
