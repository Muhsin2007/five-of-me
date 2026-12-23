import { FLOW } from '../config';
import type { MapData } from '../maps/types';
import type { Ghost } from '../replay/Ghost';
import { createRun, isLiveAlive, nextRound, restartRound, stepRun, type RunState } from '../sim/run';
import type { Input } from '../sim/types';
import { FixedClock } from './clock';

/**
 * idle: a menu is open and nothing is being played. over: the run has ended.
 * resuming: the short countdown after a pause.
 */
export type Phase = 'idle' | 'playing' | 'transition' | 'paused' | 'resuming' | 'over';

export interface FlowHooks {
  /** The input of the live player for the next tick. */
  read(run: RunState): Input;
  /** Right before and right after every simulated tick. */
  beforeTick(): void;
  afterTick(): void;
  /** A round is about to begin, from its first tick. */
  roundStarted(): void;
}

/**
 * The course of a run over time: rounds, the break between them, and pausing.
 * No Phaser and no clock of its own, so tests can drive it frame by frame. A
 * pause only withholds time from the simulation. The run never learns of it.
 */
export class RunFlow {
  run: RunState;
  phase: Phase = 'idle';
  ghost: Ghost | null = null;
  /** Multiplies time, for browser tests. Production builds ignore it. */
  speed = 1;

  private clock = new FixedClock();
  private phaseMs = 0;
  /** What a pause interrupted. */
  private held: { phase: 'playing' | 'transition'; ms: number } = { phase: 'playing', ms: 0 };

  constructor(map: MapData, private readonly hooks: FlowHooks) {
    this.run = createRun(map);
  }

  /** Forgets everything about the old run and starts round 1. */
  start(map: MapData, ghost: Ghost | null = null): void {
    this.run = createRun(map);
    this.ghost = ghost;
    this.beginRound();
  }

  /** Drops the run. Nothing of it is kept. */
  abandon(map: MapData = this.run.map): void {
    this.run = createRun(map);
    this.ghost = null;
    this.clock = new FixedClock();
    this.setPhase('idle');
  }

  /** Returns false if there is nothing to pause. */
  pause(): boolean {
    if (this.phase === 'playing' || this.phase === 'transition') this.held = { phase: this.phase, ms: this.phaseMs };
    else if (this.phase !== 'resuming') return false;
    this.setPhase('paused');
    return true;
  }

  resume(): void {
    if (this.phase === 'paused') this.setPhase('resuming');
  }

  /** For the tuning panel. The run becomes a practice run, which is never saved. */
  restartRound(): boolean {
    if (this.phase !== 'playing' && this.phase !== 'transition') return false;
    restartRound(this.run);
    this.beginRound();
    return true;
  }

  /** The number to show while resuming: 3, 2, 1. */
  get countdown(): number {
    return Math.max(1, 3 - Math.floor((3 * this.phaseMs) / FLOW.resumeMs));
  }

  /** The drawing position between the last two ticks. */
  get alpha(): number {
    const phase = this.phase === 'paused' || this.phase === 'resuming' ? this.held.phase : this.phase;
    return phase === 'transition' || phase === 'over' ? 1 : this.clock.alpha;
  }

  advance(deltaMs: number): void {
    const speed = import.meta.env.DEV ? this.speed : 1;
    const delta = Math.min(Math.max(deltaMs, 0), FLOW.maxFrameMs) * speed;
    if (this.phase === 'idle' || this.phase === 'paused' || this.phase === 'over') return;
    this.phaseMs += delta;
    if (this.phase === 'playing') this.simulate(deltaMs, speed);
    else if (this.phase === 'transition' && this.phaseMs >= FLOW.transitionMs) {
      nextRound(this.run);
      this.beginRound();
    } else if (this.phase === 'resuming' && this.phaseMs >= FLOW.resumeMs) {
      this.phase = this.held.phase;
      this.phaseMs = this.held.ms;
    }
  }

  private simulate(deltaMs: number, speed: number): void {
    const { run } = this;
    const ticks = this.clock.advance(deltaMs, speed * (isLiveAlive(run) ? 1 : FLOW.afterDeathSpeed));
    for (let i = 0; i < ticks && run.sim.outcome === 'running'; i++) {
      this.hooks.beforeTick();
      stepRun(run, this.hooks.read(run));
      this.ghost?.step();
      this.hooks.afterTick();
    }
    if (run.sim.outcome !== 'running') this.setPhase(run.finished ? 'over' : 'transition');
  }

  private beginRound(): void {
    this.clock = new FixedClock();
    this.ghost?.restart();
    this.setPhase('playing');
    this.hooks.roundStarted();
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.phaseMs = 0;
  }
}
