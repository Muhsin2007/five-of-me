/**
 * Every tuning number of the game lives here.
 *
 * Units: distances are map units (the map is 1600 x 900), durations are ticks
 * (60 ticks = 1 second). Angles used by the simulation are stored as
 * precomputed cosines and sines, because trigonometric functions may differ
 * between browsers and would break determinism.
 */
export const SIM = {
  /** Bump whenever simulation behaviour or any number in this block changes. */
  version: 3,
  tickRate: 60,
  roundTicks: 720,
  maxMembers: 5,
  captureTicks: 150,

  memberRadius: 16,
  memberSpeed: 4.5,
  /** The character stops when the cursor is this close, so it does not jitter. */
  memberStopDistance: 8,
  /** Ticks a member must stand still before the first shot. */
  memberSettleTicks: 12,
  memberFireIntervalTicks: 15,
  /**
   * A shot reaches guardRadius further than this, to the edge of the body. That
   * must stay within guardVisionRange, or guards can be sniped from safety.
   */
  memberShotRange: 390,

  /** Half angle 12 degrees: cone in which an outliving clone auto-fires. */
  holdConeCos: 0.9781476007338057,

  guardRadius: 22,
  guardVisionRange: 430,
  /** Half angle 35 degrees. */
  guardConeCos: 0.8191520442889918,
  /** Lock-on time: the aiming line is visible this long before the shot. */
  guardAimTicks: 36,
  /** After losing or killing a target, keep watching that direction this long. */
  guardLingerTicks: 45,
  /** Turn speed 3 degrees per tick, as cosine and sine. */
  guardTurnCos: 0.9986295347545738,
  guardTurnSin: 0.052335956242943835,
  guardPatrolSpeed: 1.6,

  // The guard numbers above are those of the Sentry. The other kinds only differ in what follows.
  /** Shield, half angle 75 degrees: a shot fired from inside this angle in front of it is blocked. */
  shieldFrontCos: 0.25881904510252074,
  /** The Sniper sees far, but only 8 degrees to each side. */
  sniperVisionRange: 900,
  sniperConeCos: 0.9902680687415704,
  sniperAimTicks: 60,
  /** The Scout never shoots. Guards without a target turn to what it has found if they are this close. */
  scoutAlarmRange: 450,
  /** They watch that place this long, counted from when they face it. */
  alarmWatchTicks: 90,
} as const;

/** Numbers that only affect pacing and presentation, never the simulation. */
export const FLOW = {
  /** Playback speed after the live player has died. */
  afterDeathSpeed: 3,
  /** Pause between rounds in ms. The brief allows at most 1500. */
  transitionMs: 1100,
  /** The 3-2-1 after a pause, in ms for all three numbers. */
  resumeMs: 1500,
  /** How long a new enemy is introduced. The game design allows at most 2500. */
  meetMs: 2400,
  /** A frame longer than this counts as a stall: missed time is dropped. */
  maxFrameMs: 100,
} as const;

/** After how many ms without any input a screen returns to the main menu, for the next visitor. */
export const IDLE = {
  playMs: 15_000,
  /** The screens after a run, the leaderboard, the levels, the settings and the pause menu. */
  screenMs: 10_000,
  /** In the main menu the best run of the day appears after this. */
  demoMs: 15_000,
  /** The admin screen. In the main menu, everything is made ready for a new visitor after this. */
  staffMs: 60_000,
} as const;

/** What a win is worth, and what is said after a run. None of it can change a run. */
export const GOALS = {
  /** A win has one star. With at most this many members it has two, or three. */
  twoStarMembers: 3,
  threeStarMembers: 2,
  /** "1 guard left" is only said when no more than this many were left. */
  closeGuards: 1,
  /** A nick inside a sentence is cut after this many characters. */
  nickChars: 14,
} as const;

/** The link and the picture for a friend. */
export const SHARE = {
  /** A longer link is not offered: some messengers cut it. */
  linkChars: 4000,
  /** A longer one is not even read. */
  readChars: 8000,
  /** What a link may hold once it is unpacked. Five rounds of hand play need about a tenth of it. */
  unpackedBytes: 32_768,
  picture: { width: 1200, height: 630 },
} as const;

const SHIPPED = [SIM, FLOW].flatMap((group) => Object.entries(group).map(([key, value]) => ({ group, key, value })));

/** True while a number differs from the shipped one. Only the tuning panel of development builds does that. */
export function isTuned(): boolean {
  return SHIPPED.some(({ group, key, value }) => (group as Record<string, number>)[key] !== value);
}

/** Areas of the screen that the timer, the counters and the pause button need. No wall may be under them. */
export const HUD = {
  timer: { x: 690, y: 6, w: 220, h: 84 },
  counters: { x: 28, y: 10, w: 372, h: 50 },
  /** Who has to be beaten, while the champion's outlines are shown. */
  champion: { x: 28, y: 62, w: 408, h: 34 },
  /** The word. The bar behind it is a little wider. */
  pause: { x: 1484, y: 8, w: 106, h: 66 },
} as const;
