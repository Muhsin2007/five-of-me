/** Colours and type shared by everything that draws. */

export const COLOR = {
  floor: 0x14171f,
  grid: 0x1c202b,
  wall: 0xaeb6c6,
  shade: 0x05070c,
  white: 0xffffff,
  button: 0x2a3142,
  buttonHover: 0x3d4760,
  row: 0x1b202c,
  /** The player's own row and the main button of a screen. */
  own: 0x2f6f4f,
  ownHover: 0x3c8c64,
  /** Reserved for guards and what they are about to do. */
  danger: 0xff2e3f,
} as const;

/** One colour per member, by index. None of them may be close to `danger`. */
const MEMBER_COLORS = [0x38b6ff, 0xffe14a, 0x3ddc84, 0xb98aff, 0xff9f2e] as const;

export function memberColor(index: number): number {
  return MEMBER_COLORS[index % MEMBER_COLORS.length]!;
}

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Drawing order of the layers. Units walk in front of the timer, so nobody can disappear behind it. */
export const DEPTH = {
  floor: 0,
  ground: 1,
  /** The routes in a replay of a win. */
  trails: 1.5,
  walls: 2,
  hud: 3,
  units: 4,
  numbers: 5,
  effects: 6,
  overlay: 7,
  overlayText: 8,
} as const;
