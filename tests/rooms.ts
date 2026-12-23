import type { GuardKind, Rect } from '../src/maps/types';
import { SIM } from '../src/config';
import { createState } from '../src/sim/sim';
import { Stepper, fire, guardAt, makeMap, place } from './helpers';

// Small test worlds. Every distance and duration is derived from SIM, so tuning
// does not break the tests.

export type Point = [x: number, y: number];

export const VISION = SIM.guardVisionRange;
export const RANGE = SIM.memberShotRange;
export const SETTLE = SIM.memberSettleTicks;
export const INTERVAL = SIM.memberFireIntervalTicks;
/** Locked on tick 1, then guardAimTicks more ticks. */
export const DEATH_TICK = 1 + SIM.guardAimTicks;

export const degreesOf = (cos: number): number => (Math.acos(cos) * 180) / Math.PI;
export const VISION_CONE = degreesOf(SIM.guardConeCos);
export const HOLD_CONE = degreesOf(SIM.holdConeCos);
export const TURN = degreesOf(SIM.guardTurnCos);

export const GUARD = { x: 800, y: 450 };
/** Out of the guard's vision range. */
export const AWAY: Point = [GUARD.x - VISION - 100, GUARD.y];
/** Behind the guard's back. */
export const BEHIND: Point = [GUARD.x + 100, GUARD.y];

/** A point in front of the guard, at an angle from its facing. */
export function front(distance: number, degrees = 0): Point {
  const a = (degrees * Math.PI) / 180;
  return [GUARD.x - distance * Math.cos(a), GUARD.y + distance * Math.sin(a)];
}

/** Members in an empty room with one guard that looks left. */
export function duel(positions: Point[], walls: Rect[] = [], kind?: GuardKind): Stepper {
  const state = createState(makeMap({ guards: [guardAt(GUARD.x, GUARD.y, -1, 0, kind)], walls }), positions.length);
  positions.forEach(([x, y], i) => place(state, i, x, y));
  return new Stepper(state);
}

export const SHOOTER = { x: 400, y: 450 };

/** Members at SHOOTER facing right, and guards that look away from them. */
export function gallery(guards: Point[], walls: Rect[] = [], members = 1): Stepper {
  const state = createState(
    makeMap({ spawn: SHOOTER, walls, guards: guards.map(([x, y]) => guardAt(x, y, 1, 0)) }),
    members,
  );
  for (const m of state.members) {
    m.dirX = 1;
    m.dirY = 0;
  }
  return new Stepper(state);
}

/** A point at a distance straight ahead of the shooter, moved sideways by `aside`. */
export const ahead = (distance: number, aside = 0): Point => [SHOOTER.x + distance, SHOOTER.y + aside];
export const wallAhead = (distance: number): Rect => ({ x: SHOOTER.x + distance, y: 400, w: 20, h: 100 });
export const shootRight = () => [fire(1500, SHOOTER.y)];
