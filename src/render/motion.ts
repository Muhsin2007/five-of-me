/** The small movements of a unit. Only for the eye: the simulation never hears of them. */

/** Map units between two steps with the same foot. */
const STRIDE = 76;
const BOB = 0.03;
const SWAY = (2 * Math.PI) / 180;
/** Slower than this, in map units per ms, counts as standing. */
const WALKING = 0.03;
/** How long it takes to start and to stop swaying. */
const EASE_MS = 90;
export const RECOIL_MS = 120;
const RECOIL = 4;
/** The way back takes longer than the kick. */
const KICK = 0.25;
const HOVER_MS = 2600;
export const SPIN_MS = 700;

export interface Posture {
  /** Factor for the size. */
  readonly scale: number;
  /** Turned away from the facing direction, in radians. */
  readonly turn: number;
  /** Pushed back against the facing direction, in map units. */
  readonly back: number;
  /** Height above the floor: 0 low, 1 high. Always 0 for a unit that does not hover. */
  readonly height: number;
}

const STILL: Posture = { scale: 1, turn: 0, back: 0, height: 0 };

export class Motion {
  private step = 0;
  /** 0 standing, 1 walking. */
  private walking = 0;
  private sinceShot = Infinity;
  private sinceSpin = Infinity;
  private time: number;

  /** `offset` keeps units that hover from moving in step. */
  constructor(private readonly hovers = false, offset = 0) {
    this.time = offset * HOVER_MS;
  }

  shoot(): void {
    this.sinceShot = 0;
  }

  /** Turns once around itself. The ring of a Scout does that when it raises the alarm. */
  spin(): void {
    this.sinceSpin = 0;
  }

  /** `distance` is how far the unit has moved in these ms. */
  advance(deltaMs: number, distance: number): void {
    if (deltaMs <= 0) return;
    this.time += deltaMs;
    this.sinceShot += deltaMs;
    this.sinceSpin += deltaMs;
    const goal = !this.hovers && distance > WALKING * deltaMs ? 1 : 0;
    const change = deltaMs / EASE_MS;
    this.walking += Math.max(-change, Math.min(goal - this.walking, change));
    this.step = (this.step + distance / STRIDE) % 1;
  }

  /** With `reduced` nothing moves by itself. */
  posture(reduced: boolean): Posture {
    if (reduced) return STILL;
    const angle = this.step * Math.PI * 2;
    const height = this.hovers ? 0.5 + 0.5 * Math.sin((this.time / HOVER_MS) * Math.PI * 2) : 0;
    return {
      // Two steps per stride, so the body bobs twice while it sways once.
      scale: 1 + BOB * this.walking * Math.sin(angle * 2) + BOB * 0.5 * height,
      turn: SWAY * this.walking * Math.sin(angle) + spun(this.sinceSpin / SPIN_MS),
      back: RECOIL * recoil(this.sinceShot / RECOIL_MS),
      height,
    };
  }
}

function recoil(t: number): number {
  if (t >= 1) return 0;
  return t < KICK ? t / KICK : (1 - t) / (1 - KICK);
}

/** A whole turn that starts fast and comes to rest. */
function spun(t: number): number {
  return t >= 1 ? 0 : (1 - (1 - t) ** 2) * Math.PI * 2;
}

/** Swings between 0 and 1 once per `period`. */
export function pulse(timeMs: number, period: number): number {
  return 0.5 - 0.5 * Math.cos((timeMs / period) * Math.PI * 2);
}
