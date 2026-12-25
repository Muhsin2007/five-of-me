import type Phaser from 'phaser';
import type { Result } from '../board/types';
import { nextStar, starsOf } from '../goals/stars';
import { titlesFor, type TitleId } from '../goals/titles';
import type { MapData } from '../maps/types';
import { KINDS, kindOf } from '../sim/kinds';
import { label } from './label';
import { shortResult } from './LevelCard';
import { RIGHT, SECONDARY, TEXT } from './palette';
import { Stars } from './Stars';

const X = 1130;
const TITLES_TOP = 366;
const TITLE_STEP = 82;

/** What there is to do on the chosen level, beside the grid. Returns everything it has drawn. */
export function drawLevelDetails(
  scene: Phaser.Scene, map: MapData, best: Result | undefined, earned: readonly TitleId[],
): { destroy(): void }[] {
  const text = (y: number, size: number, content: string, color: string, weight: 500 | 600 = 500, x = X, origin = 0): Phaser.GameObjects.Text =>
    label(scene, x, y, size, content, color, origin, weight);
  const kinds = new Set(map.guards.map(kindOf));
  const enemies = KINDS.filter((kind) => kinds.has(kind)).join(', ');
  const drawn: { destroy(): void }[] = [
    text(156, 46, map.name, TEXT, 600),
    text(200, 26, `${map.guards.length} guards: ${enemies}`, SECONDARY),
    new Stars(scene, X, 254, starsOf(best), 17),
    text(256, 30, best?.won ? shortResult(best, map.guards.length) : 'Not won yet', TEXT, 500, RIGHT, 1),
    text(300, 26, nextStar(best) ?? 'All stars earned', SECONDARY).setName('next star'),
  ];
  titlesFor(map).forEach(({ id, name, need }, i) => {
    const y = TITLES_TOP + i * TITLE_STEP;
    const has = earned.includes(id);
    drawn.push(
      text(y, 32, name, has ? TEXT : SECONDARY, 600).setName(`title ${id}`),
      text(y + 32, 24, need, SECONDARY),
    );
    if (has) drawn.push(text(y, 24, 'Earned', TEXT, 500, RIGHT, 1));
  });
  return drawn;
}
