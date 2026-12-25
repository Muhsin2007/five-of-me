import type Phaser from 'phaser';
import { isTuned } from '../config';
import type { Run } from '../board/types';
import { dayOf, levelOfDay } from '../goals/day';
import type { Race } from '../goals/race';
import { levelAfter } from '../progress/progress';
import type { FinishedRun } from './FinishedRun';
import type { PlayScene } from './PlayScene';

/**
 * How the scenes hand over to each other. Play always stays at the bottom, and
 * at most one other screen is open on top of it. To add a screen, write a scene,
 * list it in main.ts, and give the menu one more entry (see MenuScene).
 */

/**
 * Challenge: Play goes through the levels in order. Free: started from the level screen. Daily: the level of
 * the day. Friend: from the link of a friend. The rules are the same.
 */
export type Mode = 'challenge' | 'free' | 'daily' | 'friend';

export interface FinishedData {
  readonly finished: FinishedRun;
}

export interface NickData extends FinishedData {
  /** The screen that comes after the name. After the results it is the leaderboard. */
  readonly back?: 'share';
}

export interface SettingsData {
  /** The screen that opened them. */
  readonly back: 'menu' | 'pause';
}

export type Tab = 'daily' | 'today' | 'all';

export interface BoardData {
  readonly mapId: string;
  /** The run that was just saved, or null when the board was opened from the menu. */
  readonly ownId: string | null;
  /** The run is a win in the Challenge, so the next level comes after it. */
  readonly wonLevel?: boolean | undefined;
  /** Leave it out to let the board choose. */
  readonly tab?: Tab | undefined;
}

/** A screen to open later, together with what it needs. */
export interface Destination {
  readonly key: string;
  readonly data?: object;
}

export interface ReplayData {
  readonly run: Run;
  readonly next: Destination;
  /** Line at the bottom. */
  readonly caption: string;
  /** The run it belongs to, if it has just ended and is not saved yet. */
  readonly finished?: FinishedRun;
}

/** The first screen after a run. Every way through them ends on the leaderboard. */
export function afterRun(finished: FinishedRun): Destination {
  const { record } = finished;
  const results: Destination = { key: 'results', data: { finished } satisfies FinishedData };
  if (!record || isTuned()) return results;
  if (!record.won) return { key: 'loss', data: { finished } satisfies FinishedData };
  const data: ReplayData = { run: record, next: results, caption: 'Your win', finished };
  return { key: 'replay', data };
}

export function playScene(from: Phaser.Scene): PlayScene {
  return from.scene.get('play') as PlayScene;
}

/** Replaces the open screen by another one. */
export function open(from: Phaser.Scene, { key, data }: Destination): void {
  from.scene.start(key, data ?? {});
}

/** Closes the open screen and starts a run on the selected level, or on another one. */
export function startRun(from: Phaser.Scene, mapId?: string, race: Race = 'nobody'): void {
  const play = playScene(from);
  from.scene.stop();
  // Another level than the selected one can only come from the leaderboard, where nothing is locked.
  if (mapId !== undefined && mapId !== play.run.map.id) play.select(mapId, 'free');
  play.startRun(race);
}

/** The level of the day. It can be played even while it is locked in the Challenge. */
export function startDaily(from: Phaser.Scene): void {
  const day = dayOf(Date.now());
  playScene(from).select(levelOfDay(day).id, 'daily', { day });
  startRun(from);
}

/** Once more, alone. Only a friend who sent a link stays. */
export function playAgain(from: Phaser.Scene, mapId: string): void {
  const { friend } = playScene(from);
  startRun(from, mapId, friend?.mapId === mapId ? 'friend' : 'nobody');
}

/** R does the same as Play again. */
export function onRestartKey(scene: Phaser.Scene, restart: () => void): void {
  scene.input.keyboard?.on('keydown-R', (event: KeyboardEvent) => {
    if (!event.repeat && !event.ctrlKey && !event.metaKey) restart();
  });
}

/** Whether the next level is open and comes next. */
export function isLevelWon(from: Phaser.Scene, { record }: FinishedRun): boolean {
  return playScene(from).mode === 'challenge' && record?.won === true && !isTuned();
}

/** On to the level after this one, or to the ending. */
export function nextLevel(from: Phaser.Scene, mapId: string): void {
  const next = levelAfter(mapId);
  if (!next) return leaveTo(from, 'ending');
  playScene(from).select(next.id, 'challenge');
  startRun(from);
}

export function openLevels(from: Phaser.Scene): void {
  const play = playScene(from);
  play.select(play.freeLevel, 'free');
  open(from, { key: 'levels' });
}

/** Leaves the run, if there is one, without saving it. */
export function leaveTo(from: Phaser.Scene, key: 'menu' | 'levels' | 'ending'): void {
  playScene(from).abandon();
  open(from, { key });
}
