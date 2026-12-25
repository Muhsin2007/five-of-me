import type Phaser from 'phaser';
import { describeResult } from '../board/text';
import type { Result } from '../board/types';
import { levelNumber } from '../maps';
import type { MapData } from '../maps/types';
import { KINDS, kindOf } from '../sim/kinds';
import { Button } from './Button';
import { label } from './label';
import { SECONDARY, TEXT } from './palette';
import { drawMapPreview } from './World';

export const CARD = { w: 464, h: 208 } as const;
const PAD = 18;
/** The small picture of the map, from the top left corner of the card. */
const PREVIEW = { y: 58, scale: 0.15 } as const;
const COLUMN = PAD + 1600 * PREVIEW.scale + 18;

/** One level on the level screen: number, name, picture, enemies and the best result. */
export function createLevelCard(
  scene: Phaser.Scene, left: number, top: number, map: MapData, best: Result | undefined, onClick: () => void, ready: () => boolean,
): Button {
  const card = new Button(scene, left + PAD, top + CARD.h / 2, '', onClick, {
    name: `level ${map.id}`, width: CARD.w, height: CARD.h, ready,
  });
  const text = (dx: number, dy: number, size: number, content: string, color: string): void => {
    card.attach(label(scene, left + dx, top + dy, size, content, color, 0, size > 24 ? 600 : 500));
  };
  text(PAD, 32, 32, `${levelNumber(map.id)}  ${map.name}`, TEXT);
  const picture = scene.add.graphics().setDepth(21).setScale(PREVIEW.scale).setPosition(left + PAD, top + PREVIEW.y);
  drawMapPreview(picture, map);

  const kinds = new Set(map.guards.map(kindOf));
  KINDS.filter((kind) => kinds.has(kind)).forEach((kind, i) => {
    text(COLUMN, 70 + i * 28, 24, kind[0]!.toUpperCase() + kind.slice(1), SECONDARY);
  });
  // A lost run without its first word: the guards say that it was not a win.
  if (best) text(COLUMN, 182, 24, describeResult(best, map.guards.length).replace(/^Lost, |, \d+% captured$/g, ''), TEXT);
  return card;
}
