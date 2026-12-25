import Phaser from 'phaser';
import { audio, hearTick } from '../audio';
import type { Board } from '../board/Board';
import { winsToBeat } from '../board/ranking';
import { describeResult } from '../board/text';
import type { Run } from '../board/types';
import { FLOW, HUD, isTuned } from '../config';
import { capitalised, friendName, whose } from '../goals/names';
import { isBehind, ownBest, type Race } from '../goals/race';
import { getMap } from '../maps';
import type { MapData } from '../maps/types';
import { progress } from '../progress';
import { currentLevel, toIntroduce } from '../progress/progress';
import { Button, PAD } from '../render/Button';
import { Effects } from '../render/Effects';
import { Hud } from '../render/Hud';
import { Poses } from '../render/poses';
import { shake } from '../render/shake';
import { createWorld, type Aim, type World } from '../render/World';
import { Ghost } from '../replay/Ghost';
import { isLiveAlive, liveIndex, type RunState } from '../sim/run';
import type { Input } from '../sim/types';
import { FinishedRun, type Occasion } from './FinishedRun';
import type { MeetData } from './MeetScene';
import { afterRun, type Mode } from './navigation';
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
  mode: Mode = 'challenge';
  /** The date, while the level of the day is played. */
  day: string | null = null;
  /** The run of the friend whose link was accepted. */
  friend: Run | null = null;
  /** Plays instead of the mouse, for browser tests. Production builds do not contain the call. */
  autopilot: ((run: RunState) => Input | null) | null = null;

  private poses: Poses;
  private ghostPoses: Poses | null = null;
  /** How the HUD calls the owner of the ghost. */
  private rival = '';
  /** The HUD says that the ghost is ahead. */
  private behind = false;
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

  /** `freeLevel` is the level that the level screen opens with. */
  constructor(private readonly board: Board, public freeLevel: string) {
    super('play');
    this.drawn = currentLevel(progress.current);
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
    this.pauseButton = new Button(this, x + w - PAD, y + h / 2, 'Pause', () => this.pauseRun(), {
      name: 'pause', size: 32, height: h, align: 'right', outlined: true,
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
    this.scene.launch('idle');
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

  /** Makes a level the one that Play starts, and drops the run. */
  select(mapId: string, mode = this.mode, { day = null, friend = null }: Occasion = {}): void {
    this.abandon();
    this.mode = mode;
    this.day = day;
    this.friend = friend;
    if (mode === 'free') this.freeLevel = mapId;
    this.flow.abandon(getMap(mapId));
  }

  /**
   * Starts the selected level, after introducing an enemy that is new there.
   * `race` shows the win of somebody as outlines.
   */
  startRun(race: Race = 'nobody'): void {
    const { map } = this.run;
    const go = (): void => {
      const ghost = this.findGhost(race, map.id);
      this.rival = !ghost ? '' : race === 'friend' ? friendName(ghost.record.nick) : race === 'own' ? 'your best' : whose(ghost.record);
      this.begin(map, ghost);
    };
    const kind = toIntroduce(progress.current, map);
    if (!kind) return go();
    this.abandon();
    progress.introduced(kind);
    this.scene.launch('meet', { kind, map, go } satisfies MeetData);
  }

  /** The same map and the same ghost again. */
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
    this.behind = false;
    this.hasMoved = false;
    this.hasShot = false;
    this.scene.setVisible(true);
    this.input.setDefaultCursor('crosshair');
    this.pointer.begin();
    audio.silenceGame();
    this.flow.start(map, ghost);
    // The nick comes last: if the line is too long, that is what gets cut.
    this.hud.showChampion(ghost && `To beat: ${describeResult(ghost.record, map.guards.length)}, ${this.rival}`);
  }

  private findGhost(race: Race, mapId: string): Ghost | null {
    for (const run of this.runsToRace(race, mapId)) {
      try {
        return new Ghost(run);
      } catch (error) {
        console.warn('A stored win cannot be played.', error);
      }
    }
    return null;
  }

  /** The first one that can be played is the ghost. */
  private runsToRace(race: Race, mapId: string): Run[] {
    const runs = this.board.runs(mapId);
    switch (race) {
      case 'nobody': return [];
      case 'own': return [ownBest(progress.current, mapId, runs)].filter((run) => run !== undefined);
      case 'champion': return winsToBeat(runs);
      case 'friend': return this.friend ? [this.friend] : [];
    }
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
    this.world.add(sim.events);
    this.effects.add(sim);
    for (const event of sim.events) {
      if (event.type === 'shot' && event.by === 'member' && event.index === live) this.hasShot = true;
      if (event.type === 'memberDied' && event.member === live) shake(this);
    }
    const player = sim.members[live]!;
    if (Math.hypot(player.x - map.spawn.x, player.y - map.spawn.y) > MOVED_DISTANCE) this.hasMoved = true;
    this.watchRace();
  }

  /** Says that the ghost is ahead as soon as nothing can change it any more. */
  private watchRace(): void {
    const { ghost, run } = this.flow;
    if (!ghost || this.behind) return;
    const { tick, capture } = run.sim;
    if (!isBehind({ round: run.round, tick, capture }, ghost.record)) return;
    this.behind = true;
    this.hud.showChampion(`${capitalised(this.rival)} is ahead, ${describeResult(ghost.record, run.map.guards.length)}`);
  }

  private finish(): void {
    this.input.setDefaultCursor('default');
    audio.setMusic(0);
    const { day, friend } = this;
    const finished = new FinishedRun(this.run, this.board, Date.now(), { day, friend });
    const { record, titles } = finished;
    if (record && !isTuned()) {
      const had = progress.current.titles[record.mapId] ?? [];
      finished.newTitle = titles.find((id) => !had.includes(id)) ?? null;
      progress.finished(record, titles, this.mode === 'challenge');
    }
    const { key, data } = afterRun(finished);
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
      sim: run.sim, poses, live, aim, delta,
      ghost: ghost && ghostPoses && !isTuned() ? { sim: ghost.run.sim, poses: ghostPoses } : null,
    });
    this.effects.draw(delta, run.sim, poses, alpha);
    // Nothing of a round may compete with a screen on top of it.
    this.hud.setVisible(phase === 'playing' || phase === 'resuming');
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
