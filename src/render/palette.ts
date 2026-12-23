/** Colours and type shared by everything that draws. */

export const COLOR = {
  /** Of the small pictures of the maps. In the game the floor is a picture. */
  floor: 0x1d2739,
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

/** Radius of the ring around every member. */
export const MEMBER_RING = 31;

/** Drawing order of the layers, from art/README.md. */
export const DEPTH = {
  /** Floor, site and the shadows of the walls. */
  floor: 0,
  ground: 1,
  /** The routes in a replay of a win. */
  trails: 1.5,
  /** Above the cones, which may bleed slightly over a corner between two rays. */
  walls: 2,
  shadows: 3,
  units: 4,
  /** Aiming lines, shots, pieces. */
  effects: 5,
  /** Capture ring, rings and badges of the members. */
  marks: 6,
  numbers: 6.5,
  hud: 7,
  overlay: 8,
  overlayText: 9,
} as const;
