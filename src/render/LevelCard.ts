import type Phaser from 'phaser';
import { describeResult } from '../board/text';
import type { Result } from '../board/types';
import { MOST_STARS, starsOf } from '../goals/stars';
import { levelNumber } from '../maps';
import type { MapData } from '../maps/types';
import { Button } from './Button';
import { label } from './label';
import { TEXT } from './palette';
import { Stars } from './Stars';
import { drawMapPreview } from './World';

export const CARD = { w: 330, h: 220 } as const;
const PAD = 18;
/** The small picture of the map, from the top left corner of the card. */
const PREVIEW = { y: 53, scale: 0.15 } as const;
const STAR = 11;

/** One level on the level screen: number, name, picture, the best result and its stars. */
export function createLevelCard(
  scene: Phaser.Scene, left: number, top: number, map: MapData, best: Result | undefined, onClick: () => void, ready: () => boolean,
): Button {
  const card = new Button(scene, left + PAD, top + CARD.h / 2, '', onClick, {
    name: `level ${map.id}`, width: CARD.w, height: CARD.h, ready,
  });
  card.attach(label(scene, left + PAD, top + 28, 32, `${levelNumber(map.id)}  ${map.name}`, TEXT, 0, 600));
  card.attachStars(new Stars(scene, left + PAD + map.width * PREVIEW.scale - MOST_STARS * Stars.step(STAR) + 4, top + 203, starsOf(best), STAR));
  const picture = scene.add.graphics().setDepth(21).setScale(PREVIEW.scale).setPosition(left + PAD, top + PREVIEW.y);
  drawMapPreview(picture, map);
  if (best) card.attach(label(scene, left + PAD, top + 204, 24, shortResult(best, map.guards.length), TEXT));
  return card;
}

/** A lost run without its first word: the guards say that it was not a win. */
export function shortResult(best: Result, guards: number): string {
  return describeResult(best, guards).replace(/^Lost, |, \d+% captured$/g, '');
}
