import type { MapData } from '../maps/types';

/** One tick of player input. x and y are integers in map units. */
export interface Input {
  readonly x: number;
  readonly y: number;
  readonly fire: boolean;
}

export type Outcome = 'running' | 'won' | 'lost';

export interface Member {
  x: number;
  y: number;
  /** Unit facing vector. */
  dirX: number;
  dirY: number;
  alive: boolean;
  /** Consecutive ticks without movement. */
  stillTicks: number;
  /** Ticks until the next shot is allowed. */
  cooldown: number;
  /** True when the recording ran out while alive: the clone holds its angle. */
  holding: boolean;
}

/** alert: a Scout has raised the alarm, and the guard watches the place where it saw somebody. */
export type GuardMode = 'watch' | 'locked' | 'linger' | 'alert';

export interface Guard {
  x: number;
  y: number;
  /** Unit facing vector. */
  dirX: number;
  dirY: number;
  alive: boolean;
  mode: GuardMode;
  /** Member index the guard is locked on, or -1. */
  target: number;
  /** locked: ticks since lock-on. linger: ticks left. alert: ticks left once it faces the place. */
  timer: number;
  /** The place to watch while the mode is alert, otherwise 0. */
  alertX: number;
  alertY: number;
  patrolIndex: number;
  patrolWait: number;
}

/** Things that happened during the last step, for drawing and tests only. */
export type SimEvent =
  | {
      type: 'shot';
      by: 'member' | 'guard';
      index: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      hit: boolean;
    }
  /** A Shield has stopped the shot that ends at (x, y). It comes right after that shot, which counts as no hit. */
  | { type: 'blocked'; guard: number; by: number; x: number; y: number }
  | { type: 'lock'; guard: number; member: number }
  /** A Scout has seen somebody at (x, y). It comes right after its lock. */
  | { type: 'alarm'; guard: number; x: number; y: number }
  | { type: 'guardDied'; guard: number; by: number }
  | { type: 'memberDied'; member: number; by: number }
  | { type: 'hold'; member: number };

export interface SimState {
  readonly map: MapData;
  /** Number of completed ticks. */
  tick: number;
  members: Member[];
  guards: Guard[];
  /** Ticks of capture progress, up to SIM.captureTicks. All sites share it. */
  capture: number;
  /** True if every site held a living member during the last tick. */
  capturing: boolean;
  kills: number;
  outcome: Outcome;
  /** Replaced on every step. Not part of the state hash. */
  events: SimEvent[];
}
