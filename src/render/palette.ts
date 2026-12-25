/** Colours and type of the whole game. No scene uses a colour that is not in this file. */

export const COLOR = {
  background: 0x121315,
  /** Text, the selected row, the ring of the live player, the timer. */
  text: 0xece8df,
  /** The same row while it is held down. */
  pressed: 0xcfcabd,
  /** Notes, hints and whatever cannot be used right now. */
  secondary: 0x9a978f,
  /** Enemies and their cones. Never a button. */
  enemy: 0xc8303c,
  /** What enemies shoot, and where they aim. */
  enemyShot: 0xff4a57,
  /** Of the small flat maps. In a level the floor and the walls are pictures. */
  floor: 0x24262a,
  wall: 0x9a978f,
  /** Behind rows of a table and the track of a slider. */
  quiet: 0x24262a,
} as const;

/** One colour per member, by index. Only used for that member: ring, number, route, name. */
const MEMBER_COLORS = [0x4e97d8, 0xe8b23a, 0x5bb882, 0x9a80d8, 0xe77b3c] as const;

export function memberColor(index: number): number {
  return MEMBER_COLORS[index % MEMBER_COLORS.length]!;
}

/** `0xece8df` as text needs it: `#ece8df`. */
export const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

export const TEXT = css(COLOR.text);
export const SECONDARY = css(COLOR.secondary);
export const DARK = css(COLOR.background);

/** Every screen starts at this line on the left and ends at the same distance on the right. */
export const LEFT = 96;
export const RIGHT = 1600 - LEFT;

/** Radius of the ring around every member. */
export const MEMBER_RING = 40;

/** How much of the floor a cone covers. */
export const CONE_ALPHA = 0.2;

/** Drawing order of the layers, from art/v2/README.md. */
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
  /** Capture ring, rings and numbers of the members. */
  marks: 6,
  numbers: 6.5,
  hud: 7,
  overlay: 8,
  overlayText: 9,
} as const;
