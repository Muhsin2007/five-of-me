export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A patrol stop: walk to (x, y), then watch direction (faceX, faceY) for `wait` ticks. */
export interface PatrolPoint {
  readonly x: number;
  readonly y: number;
  readonly faceX: number;
  readonly faceY: number;
  readonly wait: number;
}

export type GuardKind = 'sentry' | 'shield' | 'sniper' | 'scout';

export interface GuardSpec {
  /** A Sentry if it is left out. */
  readonly kind?: GuardKind;
  readonly x: number;
  readonly y: number;
  /** Facing direction, any non-zero length. */
  readonly faceX: number;
  readonly faceY: number;
  /** Optional loop of patrol stops. Must have at least 2 entries if present. */
  readonly patrol?: readonly PatrolPoint[];
}

/** A capture point: a circle that somebody has to stand in. */
export interface Site {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export interface MapData {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly spawn: { readonly x: number; readonly y: number };
  /** One or two. With two of them, both must hold somebody at the same time. */
  readonly sites: readonly Site[];
  readonly walls: readonly Rect[];
  readonly guards: readonly GuardSpec[];
}
