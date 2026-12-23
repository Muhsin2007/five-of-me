import type Phaser from 'phaser';
import type { Result } from '../board/types';
import { describeResult } from '../board/text';
import { levelNumber } from '../maps';
import type { MapData } from '../maps/types';
import { KINDS, kindOf } from '../sim/kinds';
import { GUARD_ART } from './art';
import { Button } from './Button';
import { label } from './label';
import { COLOR } from './palette';
import { drawMapPreview } from './World';

export const CARD = { w: 500, h: 212 } as const;
/** The small picture of the map, from the top left corner of the card. */
const PREVIEW = { x: 16, y: 60, scale: 0.15 } as const;
/** The column beside it. */
const COLUMN = 274;
const ICON = { size: 100, step: 54, y: 88 } as const;

export interface LevelCardOptions {
  readonly locked: boolean;
  readonly chosen: boolean;
  /** The player's best result, if there is one. */
  readonly best: Result | undefined;
  readonly ready: () => boolean;
}

/** One level on the level screen: number, name, picture, enemies and the best result. `x` and `y` are its middle. */
export class LevelCard {
  private readonly parts: { destroy(): void }[] = [];

  constructor(scene: Phaser.Scene, x: number, y: number, map: MapData, onClick: () => void, options: LevelCardOptions) {
    const { locked, chosen, best, ready } = options;
    const left = x - CARD.w / 2;
    const top = y - CARD.h / 2;
    const text = (dx: number, dy: number, size: number, content: string, color?: string): void => {
      this.parts.push(label(scene, left + dx, top + dy, size, content, color, 0).setDepth(21));
    };
    this.parts.push(new Button(scene, x, y, CARD.w, CARD.h, '', onClick, {
      name: `level ${map.id}`, ready: () => !locked && ready(), fill: COLOR.row, hover: locked ? COLOR.row : COLOR.buttonHover,
    }));
    text(PREVIEW.x, 32, 30, `${levelNumber(map.id)}. ${map.name}`, locked ? '#8a93a8' : undefined);

    const picture = scene.add.graphics().setDepth(21).setScale(PREVIEW.scale)
      .setPosition(left + PREVIEW.x, top + PREVIEW.y).setAlpha(locked ? 0.3 : 1);
    drawMapPreview(picture, map);
    this.parts.push(picture);

    const kinds = new Set(map.guards.map(kindOf));
    KINDS.filter((kind) => kinds.has(kind)).forEach((kind, i) => {
      const image = scene.add.image(left + COLUMN + 24 + i * ICON.step, top + ICON.y, GUARD_ART[kind].key);
      this.parts.push(image.setDepth(21).setDisplaySize(ICON.size, ICON.size).setAlpha(locked ? 0.35 : 1));
    });

    if (locked) {
      this.parts.push(drawLock(scene, left + PREVIEW.x + (map.width * PREVIEW.scale) / 2, top + PREVIEW.y + 66));
      text(COLUMN, 160, 24, `Win level ${levelNumber(map.id) - 1} first`, '#c4cbdb');
    } else {
      text(COLUMN, 144, 22, best ? 'Your best' : 'Not played yet', '#c4cbdb');
      // Without the first word: there is no room for it, and the guards say that it was not a win.
      if (best) text(COLUMN, 174, 23, describeResult(best, map.guards.length).replace(/^Lost - |captured$/g, ''));
    }
    if (chosen) this.parts.push(scene.add.rectangle(x, y, CARD.w, CARD.h).setStrokeStyle(5, COLOR.white).setDepth(22));
  }

  destroy(): void {
    this.parts.forEach((part) => part.destroy());
  }
}

function drawLock(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Graphics {
  const lock = scene.add.graphics().setDepth(22);
  lock.lineStyle(8, COLOR.white, 1).beginPath().arc(x, y - 10, 17, Math.PI, 0).strokePath();
  return lock.fillStyle(COLOR.white, 1).fillRoundedRect(x - 27, y - 10, 54, 42, 7)
    .fillStyle(COLOR.shade, 1).fillCircle(x, y + 8, 6).fillRect(x - 3, y + 8, 6, 12);
}
