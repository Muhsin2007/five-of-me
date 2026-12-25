import { MAPS } from '../maps';

const KEY = 'five-of-me.default-map';

/** The level that the level screen opens with, when the page loads and for every new visitor. */
export function loadDefaultMap(): string {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    // Without storage the first map is the default.
  }
  return MAPS.find((map) => map.id === stored)?.id ?? MAPS[0]!.id;
}

/** Returns false if the choice could not be kept. */
export function saveDefaultMap(mapId: string): boolean {
  try {
    localStorage.setItem(KEY, mapId);
    return true;
  } catch {
    return false;
  }
}
