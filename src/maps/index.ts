import type { MapData } from './types';
import alarm from './alarm.json';
import crossfire from './crossfire.json';
import firstSteps from './first-steps.json';
import fullHouse from './full-house.json';
import longShot from './long-shot.json';
import shieldWall from './shield-wall.json';
import threeLanes from './three-lanes.json';
import timing from './timing.json';
import twoPlaces from './two-places.json';

/** The levels of the game in their order. The kinds of guards in the files are checked by validateMap. */
export const MAPS = [
  firstSteps, threeLanes, crossfire, shieldWall, timing, longShot, alarm, fullHouse, twoPlaces,
] as readonly MapData[];

/** 1 to 9. */
export function levelNumber(id: string): number {
  return MAPS.indexOf(getMap(id)) + 1;
}

/** "Level 4, Shield Wall". */
export function levelTitle(id: string): string {
  return `Level ${levelNumber(id)}, ${getMap(id).name}`;
}

export function getMap(id: string): MapData {
  const map = MAPS.find((m) => m.id === id);
  if (!map) throw new Error(`Unknown map: ${id}`);
  return map;
}
