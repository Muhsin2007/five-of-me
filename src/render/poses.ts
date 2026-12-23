import type { SimState } from '../sim/types';

export interface Pose {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
}

/** Positions to draw: a blend between the previous simulation tick and the current one. */
export class Poses {
  readonly members: Pose[];
  readonly guards: Pose[];
  private readonly oldMembers: Pose[];
  private readonly oldGuards: Pose[];

  /** Create one per round: the number of units is fixed from here on. */
  constructor(sim: SimState) {
    this.members = sim.members.map(copy);
    this.guards = sim.guards.map(copy);
    this.oldMembers = sim.members.map(copy);
    this.oldGuards = sim.guards.map(copy);
  }

  /** Call right before a simulation step. */
  remember(sim: SimState): void {
    sim.members.forEach((m, i) => assign(this.oldMembers[i]!, m));
    sim.guards.forEach((g, i) => assign(this.oldGuards[i]!, g));
  }

  /** Call once per frame. alpha 0 is the previous tick, 1 the current one. */
  blend(sim: SimState, alpha: number): void {
    sim.members.forEach((m, i) => mix(this.members[i]!, this.oldMembers[i]!, m, alpha));
    sim.guards.forEach((g, i) => mix(this.guards[i]!, this.oldGuards[i]!, g, alpha));
  }
}

function copy({ x, y, dirX, dirY }: Pose): Pose {
  return { x, y, dirX, dirY };
}

function assign(out: Pose, from: Pose): void {
  out.x = from.x;
  out.y = from.y;
  out.dirX = from.dirX;
  out.dirY = from.dirY;
}

function mix(out: Pose, a: Pose, b: Pose, t: number): void {
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  const dx = a.dirX + (b.dirX - a.dirX) * t;
  const dy = a.dirY + (b.dirY - a.dirY) * t;
  const n = Math.hypot(dx, dy);
  // Opposite directions cancel out: show the newer one.
  out.dirX = n > 0 ? dx / n : b.dirX;
  out.dirY = n > 0 ? dy / n : b.dirY;
}
