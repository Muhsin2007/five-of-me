import type { MapData } from './types';
import threeLanes from './three-lanes.json';

export const MAPS: readonly MapData[] = [threeLanes];

export function getMap(id: string): MapData {
  const map = MAPS.find((m) => m.id === id);
  if (!map) throw new Error(`Unknown map: ${id}`);
  return map;
}
