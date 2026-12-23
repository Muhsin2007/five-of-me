import Phaser from 'phaser';
import { audio, hearTick } from '../audio';
import type { Board } from '../board/Board';
import { winsToBeat } from '../board/ranking';
import { describeResult } from '../board/text';
import { FLOW, HUD, isTuned } from '../config';
import { getMap } from '../maps';
import type { MapData } from '../maps/types';
import { Button } from '../render/Button';
import { Effects } from '../render/Effects';
import { Hud } from '../render/Hud';
import { Poses } from '../render/poses';
import { COLOR } from '../render/palette';
import { createWorld, type Aim, type World } from '../render/World';
import { Ghost } from '../replay/Ghost';
import { isLiveAlive, liveIndex, type RunState } from '../sim/run';
import type { Input } from '../sim/types';
import { FinishedRun } from './FinishedRun';
import { afterRun } from './navigation';
import { PointerInput } from './PointerInput';
import { RunFlow, type Phase } from './RunFlow';

/** The first prompt stays until the player has clearly walked, not just twitched. */
const MOVED_DISTANCE = 30;

/**
 * Draws the run and connects it to the mouse, the sound and the other scenes.
 * The course of the run itself is in RunFlow. Phaser objects are created once
 * and only redrawn; everything that belongs to a run is replaced in
 * `prepareRound`. There are no Phaser timers or tweens, so nothing can outlive a run.
 */
export class PlayScene extends Phaser.Scene {
  readonly flow: RunFlow;
  /** Plays instead of the mouse, for browser tests. Production builds do not contain the call. */
  autopilot: ((run: RunState) => Input | null) | null = null;

  private poses: Poses;
  private ghostPoses: Poses | null = null;
  private hasMoved = false;
  private hasShot = false;
  /** Timestamp of the last frame, or null if the next frame must not count. */
  private lastTime: number | null = null;
  /** The map that is drawn at the moment. */
  private drawn: MapData;

  private pointer!: PointerInput;
  private world!: World;
  private effects!: Effects;
  private hud!: Hud;
  private pauseButton!: Button;

  /** `mapId` is the map that is selected at first. */
  constructor(private readonly board: Board, mapId: string) {
    super('play');
    this.drawn = getMap(mapId);
    this.flow = new RunFlow(this.drawn, {
      read: (run) => (import.meta.env.DEV && this.autopilot?.(run)) || this.pointer.read(run.sim.members[liveIndex(run)]!),
      beforeTick: () => this.beforeTick(),
      afterTick: () => this.afterTick(),
      roundStarted: () => this.prepareRound(),
    });
    this.poses = new Poses(this.run.sim);
  }

  get run(): RunState {
    return this.flow.run;
  }

  create(): void {
    const { width, height } = this.drawn;
    this.world = createWorld(this, this.drawn);
    this.effects = new Effects(this);
    this.hud = new Hud(this, width, height);
    this.pointer = new PointerInput(this.input, this.drawn);
    const { x, y, w, h } = HUD.pause;
    this.pauseButton = new Button(this, x + w / 2, y + h / 2, w, h, '', () => this.pauseRun(), {
      name: 'pause', icon: 'pause', fill: COLOR.row,
    });
    this.input.keyboard?.on('keydown-R', this.onRestartKey, this);
    this.input.keyboard?.on('keydown-ESC', this.onPauseKey, this);

    const { events } = this.game;
    events.on(Phaser.Core.Events.HIDDEN, this.onLeft, this);
    events.on(Phaser.Core.Events.VISIBLE, this.onVisible, this);
    events.on(Phaser.Core.Events.BLUR, this.onLeft, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.pointer.destroy();
      events.off(Phaser.Core.Events.HIDDEN, this.onLeft, this);
      events.off(Phaser.Core.Events.VISIBLE, this.onVisible, this);
      events.off(Phaser.Core.Events.BLUR, this.onLeft, this);
    });

    this.scene.setVisible(false);
    this.scene.launch('intro');
  }

  override update(time: number): void {
    // Phaser smooths its own delta, which would drift away from real time.
    const delta = this.lastTime === null ? 0 : Math.min(Math.max(time - this.lastTime, 0), FLOW.maxFrameMs);
    this.lastTime = time;
    const { flow } = this;
    if (flow.phase === 'idle') return;

    const before = flow.phase;
    flow.advance(delta);
    if (flow.phase === 'over' && before !== 'over') this.finish();
    this.draw(flow.phase === 'paused' || flow.phase === 'resuming' ? 0 : delta);
  }

  /** Makes a map the one that Play starts, and drops the run. */
  select(mapId: string): void {
    this.abandon();
    this.flow.abandon(getMap(mapId));
  }

  /**
   * Called by the menus and by the keys. Keeps the selected map unless told
   * otherwise. `champion` shows the best win on the map as outlines.
   */
  startRun(mapId = this.run.map.id, champion = false): void {
    this.begin(getMap(mapId), champion ? this.findChampion(mapId) : null);
  }

  /** The same map and the same champion again. */
  restartRun(): void {
    this.begin(this.run.map, this.flow.ghost);
  }

  /** Leaves the run without saving it. Nothing of it remains. */
  abandon(): void {
    this.flow.abandon();
    this.ghostPoses = null;
    this.effects.clear();
    this.cameras.main.resetFX();
    this.scene.setVisible(false);
    this.input.setDefaultCursor('default');
    audio.silenceGame();
  }

  pauseRun(): void {
    if (!this.flow.pause()) return;
    this.pointer.mute();
    this.input.setDefaultCursor('default');
    audio.silenceGame();
    audio.setMusic(0);
    this.scene.launch('pause');
  }

  resumeRun(): void {
    this.scene.stop('pause');
    this.flow.resume();
    this.pointer.mute();
    this.input.setDefaultCursor('crosshair');
    audio.setMusic(this.run.round);
  }

  /** For the tuning panel. The run becomes a practice run, which is never saved. */
  restartRound(): void {
    if (this.flow.restartRound()) this.pointer.begin();
  }

  private begin(map: MapData, ghost: Ghost | null): void {
    if (map !== this.drawn) {
      this.world.destroy();
      this.world = createWorld(this, map);
      this.drawn = map;
    }
    this.hasMoved = false;
    this.hasShot = false;
    this.scene.setVisible(true);
    this.input.setDefaultCursor('crosshair');
    this.pointer.begin();
    audio.silenceGame();
    this.flow.start(map, ghost);
    // The nick comes last: if the line is too long, that is what gets cut.
    this.hud.showChampion(ghost && `To beat: ${describeResult(ghost.record, map.guards.length)}, ${ghost.record.nick}`);
  }

  private findChampion(mapId: string): Ghost | null {
    for (const run of winsToBeat(this.board.runs(mapId))) {
      try {
        return new Ghost(run);
      } catch (error) {
        console.warn('A stored win cannot be played.', error);
      }
    }
    return null;
  }

  private prepareRound(): void {
    const { run, ghost } = this.flow;
    this.poses = new Poses(run.sim);
    this.ghostPoses = ghost && new Poses(ghost.run.sim);
    this.effects.clear();
    this.cameras.main.resetFX();
    audio.setMusic(run.round);
    audio.play('round');
  }

  private beforeTick(): void {
    const { run, ghost } = this.flow;
    this.poses.remember(run.sim);
    if (ghost) this.ghostPoses?.remember(ghost.run.sim);
  }

  private afterTick(): void {
    const { sim, map } = this.run;
    const live = liveIndex(this.run);
    hearTick(this.run);
    this.effects.add(sim.events);
    for (const event of sim.events) {
      if (event.type === 'shot' && event.by === 'member' && event.index === live) this.hasShot = true;
      if (event.type === 'memberDied' && event.member === live) this.shake();
    }
    const player = sim.members[live]!;
    if (Math.hypot(player.x - map.spawn.x, player.y - map.spawn.y) > MOVED_DISTANCE) this.hasMoved = true;
  }

  private finish(): void {
    this.input.setDefaultCursor('default');
    audio.setMusic(0);
    const { key, data } = afterRun(new FinishedRun(this.run, this.board));
    this.scene.launch(key, data);
  }

  private draw(delta: number): void {
    const { poses, ghostPoses, flow } = this;
    const { run, phase, alpha, ghost } = flow;
    const live = liveIndex(run);
    const liveAlive = isLiveAlive(run);
    const running = run.sim.outcome === 'running';
    poses.blend(run.sim, alpha);
    if (ghost) ghostPoses?.blend(ghost.run.sim, ghost.run.finished ? 1 : alpha);

    const self = poses.members[live]!;
    const steering = running && liveAlive && (phase === 'playing' || phase === 'resuming');
    const aim: Aim | null = steering ? this.pointer.read(self) : null;
    this.world.draw({
      sim: run.sim, poses, live, aim,
      ghost: ghost && ghostPoses && !isTuned() ? { sim: ghost.run.sim, poses: ghostPoses } : null,
    });
    this.effects.draw(delta, run.sim, poses, alpha);
    this.hud.update(run, phase === 'playing' && !liveAlive);
    this.hud.showPrompt(phase === 'playing' && aim && run.round === 1 ? this.promptText() : null, self);
    this.showOverlay(phase);
    this.pauseButton.setVisible(phase === 'playing' || phase === 'transition' || phase === 'resuming');
  }

  private showOverlay(phase: Phase): void {
    if (phase === 'transition') this.hud.showNextRound(this.run.round + 1);
    else if (phase === 'resuming') this.hud.showCountdown(this.flow.countdown);
    else this.hud.hideOverlay();
  }

  private promptText(): string | null {
    const touch = this.pointer.isTouch;
    if (!this.hasMoved) return touch ? 'Touch to move' : 'Move the mouse';
    if (!this.hasShot) return touch ? 'Second finger to shoot' : 'Hold to shoot';
    return null;
  }

  private shake(): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.cameras.main.shake(140, 0.004);
  }

  private onRestartKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey) return;
    const { phase } = this.flow;
    if (phase === 'playing' || phase === 'transition' || phase === 'resuming') this.restartRun();
  }

  /** The only place that listens for Esc during a run, so one press cannot pause and resume. */
  private onPauseKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (this.flow.phase !== 'paused') this.pauseRun();
    else if (this.scene.isActive('pause')) this.resumeRun();
  }

  /** The tab is hidden or the window lost the focus. */
  private onLeft(): void {
    this.pointer.mute();
    this.pauseRun();
  }

  private onVisible(): void {
    this.lastTime = null;
  }
}
