/** Every effect of the game as numbers. AudioEngine turns them into sound; nothing is downloaded. */

export type Cue =
  | 'shot' | 'guardShot' | 'hit' | 'blocked' | 'lock' | 'alarm' | 'memberDied' | 'hold' | 'capture'
  | 'win' | 'loss' | 'round' | 'lastSeconds' | 'hover' | 'click';

/** One oscillator, or filtered noise, that glides from one pitch to another and fades out. */
export interface Part {
  readonly wave: OscillatorType | 'noise';
  /** Hz. For noise this is the middle of the band that can be heard. */
  readonly from: number;
  readonly to?: number;
  /** Seconds after the start of the sound. */
  readonly at?: number;
  readonly length: number;
  readonly gain: number;
}

export interface Sound {
  /** When too many sounds play, the least important one makes room. */
  readonly priority: number;
  /** The same sound is not repeated within this many seconds: five copies often shoot together. */
  readonly gap: number;
  /** Sounds of the menus keep working while the game is paused. */
  readonly menu?: boolean;
  readonly parts: readonly Part[];
}

const note = (wave: OscillatorType, from: number, at: number, length: number, gain: number): Part =>
  ({ wave, from, at, length, gain });

export const SOUNDS: Readonly<Record<Cue, Sound>> = {
  shot: {
    priority: 1, gap: 0.05,
    parts: [
      { wave: 'noise', from: 2600, to: 900, length: 0.07, gain: 0.2 },
      { wave: 'triangle', from: 520, to: 170, length: 0.09, gain: 0.2 },
    ],
  },
  guardShot: {
    priority: 4, gap: 0.05,
    parts: [
      { wave: 'noise', from: 900, to: 240, length: 0.2, gain: 0.4 },
      { wave: 'sawtooth', from: 240, to: 60, length: 0.2, gain: 0.2 },
    ],
  },
  hit: {
    priority: 3, gap: 0.05,
    parts: [
      { wave: 'square', from: 700, to: 1050, length: 0.06, gain: 0.1 },
      { wave: 'triangle', from: 1400, to: 1400, at: 0.05, length: 0.16, gain: 0.2 },
    ],
  },
  // Metal: high notes that do not fit together, the lowest one rings on.
  blocked: {
    priority: 3, gap: 0.05,
    parts: [
      { wave: 'noise', from: 6200, to: 3800, length: 0.05, gain: 0.25 },
      note('square', 2093, 0, 0.05, 0.07),
      note('sine', 2093, 0, 0.32, 0.2), note('sine', 3310, 0, 0.22, 0.14), note('sine', 5127, 0, 0.13, 0.1),
    ],
  },
  // The sound to react to: two short high notes, unlike anything else in the game.
  lock: {
    priority: 9, gap: 0.08,
    parts: [
      { wave: 'square', from: 1175, length: 0.07, gain: 0.2 },
      { wave: 'square', from: 1760, at: 0.075, length: 0.12, gain: 0.22 },
      { wave: 'sine', from: 1760, at: 0.075, length: 0.2, gain: 0.25 },
    ],
  },
  // A short siren, up and down. Lower and longer than the warning before a shot.
  alarm: {
    priority: 8, gap: 0.2,
    parts: [
      { wave: 'sawtooth', from: 520, to: 880, length: 0.17, gain: 0.16 },
      { wave: 'sawtooth', from: 880, to: 520, at: 0.15, length: 0.17, gain: 0.16 },
      { wave: 'sawtooth', from: 520, to: 880, at: 0.3, length: 0.24, gain: 0.16 },
    ],
  },
  memberDied: {
    priority: 7, gap: 0.08,
    parts: [
      { wave: 'sawtooth', from: 330, to: 70, length: 0.42, gain: 0.2 },
      { wave: 'noise', from: 500, to: 120, length: 0.3, gain: 0.25 },
    ],
  },
  hold: {
    priority: 2, gap: 0.08,
    parts: [note('sine', 440, 0, 0.12, 0.2), note('sine', 660, 0.09, 0.22, 0.2)],
  },
  capture: { priority: 5, gap: 0.05, parts: [note('triangle', 330, 0, 0.13, 0.3)] },
  win: {
    priority: 10, gap: 0.5,
    parts: [
      note('triangle', 440, 0, 0.3, 0.25), note('triangle', 554.4, 0.11, 0.3, 0.25),
      note('triangle', 659.3, 0.22, 0.35, 0.25), note('triangle', 880, 0.33, 0.8, 0.3),
      note('sine', 440, 0.33, 0.9, 0.2),
    ],
  },
  loss: {
    priority: 10, gap: 0.5,
    parts: [
      note('triangle', 330, 0, 0.35, 0.25), note('triangle', 277.2, 0.2, 0.4, 0.25),
      note('triangle', 220, 0.42, 0.8, 0.28),
    ],
  },
  round: {
    priority: 6, gap: 0.2,
    parts: [
      { wave: 'sine', from: 220, to: 440, length: 0.18, gain: 0.25 },
      note('triangle', 660, 0.15, 0.2, 0.2),
    ],
  },
  lastSeconds: { priority: 8, gap: 0.3, parts: [note('square', 880, 0, 0.09, 0.14), note('sine', 880, 0, 0.16, 0.2)] },
  hover: { priority: 0, gap: 0.04, menu: true, parts: [note('sine', 620, 0, 0.05, 0.09)] },
  click: { priority: 6, gap: 0.04, menu: true, parts: [note('triangle', 520, 0, 0.06, 0.2), note('triangle', 780, 0.04, 0.09, 0.2)] },
};

export function lengthOf({ parts }: Sound): number {
  return Math.max(...parts.map((part) => (part.at ?? 0) + part.length));
}
