import type Phaser from 'phaser';
import type { MapData } from '../maps/types';
import type { SimState } from '../sim/types';
import type { Poses } from './poses';
import { WorldView } from './WorldView';

/**
 * ARTWORK (M5): everything a scene knows about the look of floor, walls, site
 * and units. A new look is another class with this interface, returned by
 * `createWorld`, plus `drawMapPreview` for the small pictures in the menus.
 */
export interface World {
  /** Called once per frame. */
  draw(frame: WorldFrame): void;
  destroy(): void;
}

/** Where the live player aims, or null when there is nothing to show. */
export interface Aim {
  readonly x: number;
  readonly y: number;
  readonly fire: boolean;
}

export interface WorldFrame {
  readonly sim: SimState;
  readonly poses: Poses;
  /** Index of the live player. */
  readonly live: number;
  readonly aim: Aim | null;
  /** The champion's team, drawn as faint outlines. */
  readonly ghost?: { readonly sim: SimState; readonly poses: Poses } | null;
}

export function createWorld(scene: Phaser.Scene, map: MapData): World {
  return new WorldView(scene, map);
}

export { drawMapPreview } from './WorldView';
