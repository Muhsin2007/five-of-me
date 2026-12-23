import { SIM } from '../config';
import type { GuardKind, GuardSpec, MapData } from '../maps/types';

// How the kinds of guards differ. Always read from SIM: the tuning panel changes it while the game runs.

export const KINDS: readonly GuardKind[] = ['sentry', 'shield', 'sniper', 'scout'];

export function kindOf(spec: GuardSpec): GuardKind {
  return spec.kind ?? 'sentry';
}

/** Guards of a state have the same order as in its map. */
export function kindAt(map: MapData, index: number): GuardKind {
  return kindOf(map.guards[index]!);
}

export function visionRange(kind: GuardKind): number {
  return kind === 'sniper' ? SIM.sniperVisionRange : SIM.guardVisionRange;
}

/** Cosine of half the angle that the guard sees. */
export function coneCos(kind: GuardKind): number {
  return kind === 'sniper' ? SIM.sniperConeCos : SIM.guardConeCos;
}

/** Ticks between lock-on and shot, or Infinity for a guard that never shoots. */
export function aimTicks(kind: GuardKind): number {
  if (kind === 'scout') return Infinity;
  return kind === 'sniper' ? SIM.sniperAimTicks : SIM.guardAimTicks;
}
