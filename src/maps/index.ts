import type { MapData } from './types';
import crossfire from './crossfire.json';
import threeLanes from './three-lanes.json';
import timing from './timing.json';

export const MAPS: readonly MapData[] = [threeLanes, crossfire, timing];

export function getMap(id: string): MapData {
  const map = MAPS.find((m) => m.id === id);
  if (!map) throw new Error(`Unknown map: ${id}`);
  return map;
}
