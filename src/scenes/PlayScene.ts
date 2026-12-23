import Phaser from 'phaser';
import { FLOW } from '../config';
import { MAPS, getMap } from '../maps';
import { Button } from '../render/Button';
import { Effects } from '../render/Effects';
import { Hud } from '../render/Hud';
import { MapPicker } from '../render/MapPicker';
import { Poses } from '../render/poses';
import { WorldView, type Aim } from '../render/WorldView';
import { createRun, isLiveAlive, liveIndex, nextRound, restartRound, stepRun } from '../sim/run';
import type { RunState } from '../sim/run';
import { FixedClock } from './clock';
import type { BoardData, ResultsData } from './navigation';
import { PointerInput } from './PointerInput';

/** ready: before the first click. menu: another scene is on top and has the pointer. */
type Phase = 'ready' | 'playing' | 'transition' | 'menu';

/** The first prompt stays until the player has clearly walked, not just twitched. */
const MOVED_DISTANCE = 30;

/**
 * Runs the game loop and the flow between rounds. Phaser objects are created
 * once and only redrawn; everything that belongs to a run is replaced in
 * `resetRun`. There are no Phaser timers or tweens, so nothing can outlive a run.
 */
export class PlayScene extends Phaser.Scene {
  run: RunState = createRun(MAPS[0]!);

  private clock = new FixedClock();
  private poses = new Poses(this.run.sim);
  private phase: Phase = 'ready';
  private phaseMs = 0;
  private hasMoved = false;
  private hasShot = false;

  /** Timestamp of the last frame, or null if the next frame must not count. */
  private lastTime: number | null = null;
  private paused = false;

  private pointer!: PointerInput;
  private world!: WorldView;
  private effects!: Effects;
  private hud!: Hud;
  private picker!: MapPicker;
  private boardButton!: Button;

  constructor() {
    super('play');
  }

  create(): void {
    const { map } = this.run;
    this.world = new WorldView(this, map);
    this.effects = new Effects(this);
    this.hud = new Hud(this, map.width, map.height);
    this.pointer = new PointerInput(this.input, map);
    this.picker = new MapPicker(this, map.width / 2, 590, (id) => this.pick(id));
    this.boardButton = new Button(this, map.width / 2, 770, 340, 74, 'Leaderboard', () => this.openBoard());
    this.input.on('pointerdown', this.onPointerDown, this);
    // The black bars beside the picture start and restart the game too.
    this.input.on('pointerdownoutside', this.onPointerDown, this);
    this.input.keyboard?.on('keydown-R', this.onRestartKey, this);

    const { events } = this.game;
    events.on(Phaser.Core.Events.HIDDEN, this.onHidden, this);
    events.on(Phaser.Core.Events.VISIBLE, this.onVisible, this);
    events.on(Phaser.Core.Events.BLUR, this.onBlur, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.pointer.destroy();
      events.off(Phaser.Core.Events.HIDDEN, this.onHidden, this);
      events.off(Phaser.Core.Events.VISIBLE, this.onVisible, this);
      events.off(Phaser.Core.Events.BLUR, this.onBlur, this);
    });

    this.resetRun();
    this.picker.select(map.id);
    this.setPhase('ready');
    this.hud.showStart();
  }

  override update(time: number): void {
    if (this.paused) return;
    // Phaser smooths its own delta, which would drift away from real time.
    const elapsed = this.lastTime === null ? 0 : time - this.lastTime;
    const delta = Math.min(Math.max(elapsed, 0), FLOW.maxFrameMs);
    this.lastTime = time;
    this.phaseMs += delta;

    if (this.phase === 'playing') this.simulate(delta);
    else if (this.phase === 'transition' && this.phaseMs >= FLOW.transitionMs) this.startNextRound();
    this.draw(delta);
  }

  private simulate(delta: number): void {
    const { run } = this;
    const ticks = this.clock.advance(delta, isLiveAlive(run) ? 1 : FLOW.afterDeathSpeed);
    for (let i = 0; i < ticks && run.sim.outcome === 'running'; i++) {
      this.poses.remember(run.sim);
      stepRun(run, this.pointer.read(run.sim.members[liveIndex(run)]!));
      this.consumeEvents();
    }
    if (run.sim.outcome !== 'running') this.endRound();
  }

  private consumeEvents(): void {
    const { sim } = this.run;
    const live = liveIndex(this.run);
    this.effects.add(sim.events);
    for (const event of sim.events) {
      if (event.type === 'shot' && event.by === 'member' && event.index === live) this.hasShot = true;
      if (event.type === 'memberDied' && event.member === live) this.shake();
    }
    const { spawn } = this.run.map;
    const player = sim.members[live]!;
    if (Math.hypot(player.x - spawn.x, player.y - spawn.y) > MOVED_DISTANCE) this.hasMoved = true;
  }

  private endRound(): void {
    if (this.run.finished) {
      this.setPhase('menu');
      this.input.setDefaultCursor('default');
      const data: ResultsData = { run: this.run };
      this.scene.launch('results', data);
    } else {
      this.setPhase('transition');
      this.hud.showNextRound(this.run.round + 1);
    }
  }

  /** A click on a map selects it. A click on the selected map starts, like a click anywhere else. */
  private pick(mapId: string): void {
    if (mapId === this.run.map.id) {
      this.startRun();
      return;
    }
    this.picker.select(mapId);
    this.resetRun(mapId);
  }

  private hideStart(): void {
    this.picker.setVisible(false);
    this.boardButton.setVisible(false);
  }

  private openBoard(): void {
    this.setPhase('menu');
    this.hideStart();
    this.hud.hideOverlay();
    const data: BoardData = { mapId: this.run.map.id, ownId: null };
    this.scene.launch('board', data);
  }

  private startNextRound(): void {
    nextRound(this.run);
    this.beginRound();
  }

  /** Called for the first click, and by the other scenes. Keeps the current map unless told otherwise. */
  startRun(mapId?: string): void {
    this.resetRun(mapId);
    this.hideStart();
    this.input.setDefaultCursor('crosshair');
    this.pointer.begin();
    this.beginRound();
  }

  /** For the tuning panel. The run becomes a practice run, which is never saved. */
  restartRound(): void {
    if (this.phase !== 'playing' && this.phase !== 'transition') return;
    restartRound(this.run);
    this.pointer.begin();
    this.beginRound();
  }

  /** Replace all state that belongs to a run, and the drawn map if it is another one. */
  private resetRun(mapId = this.run.map.id): void {
    if (mapId !== this.run.map.id) {
      this.world.destroy();
      this.world = new WorldView(this, getMap(mapId));
    }
    this.run = createRun(getMap(mapId));
    this.hasMoved = false;
    this.hasShot = false;
    this.prepareRound();
  }

  private beginRound(): void {
    this.prepareRound();
    this.hud.hideOverlay();
    this.setPhase('playing');
  }

  private prepareRound(): void {
    this.clock = new FixedClock();
    this.poses = new Poses(this.run.sim);
    this.effects.clear();
    this.cameras.main.resetFX();
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.phaseMs = 0;
  }

  private draw(delta: number): void {
    const { run, poses } = this;
    const live = liveIndex(run);
    const playing = this.phase === 'playing';
    const liveAlive = isLiveAlive(run);
    const alpha = playing ? this.clock.alpha : 1;
    poses.blend(run.sim, alpha);

    const self = poses.members[live]!;
    const aim: Aim | null = playing && liveAlive ? this.pointer.read(self) : null;
    this.world.draw(run.sim, poses, live, aim);
    this.effects.draw(delta, run.sim, poses, alpha);
    this.hud.update(run, playing && !liveAlive);
    this.hud.showPrompt(aim && run.round === 1 ? this.promptText() : null, self);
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

  private onPointerDown(pointer: Phaser.Input.Pointer, over?: unknown): void {
    // Phaser passes a list of objects, or the DOM element for a click on the bars.
    const onButton = Array.isArray(over) && over.length > 0;
    if (this.phase === 'ready' && pointer.leftButtonDown() && !onButton) this.startRun();
  }

  private onRestartKey(event: KeyboardEvent): void {
    if (this.phase === 'menu' || event.repeat || event.ctrlKey || event.metaKey) return;
    this.startRun();
  }

  private onHidden(): void {
    this.paused = true;
    this.pointer.mute();
  }

  private onVisible(): void {
    this.paused = false;
    this.lastTime = null;
  }

  /** The button may be released outside the window, where nobody tells us. */
  private onBlur(): void {
    this.pointer.mute();
  }
}
