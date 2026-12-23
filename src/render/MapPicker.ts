import type Phaser from 'phaser';
import { MAPS } from '../maps';
import type { MapData } from '../maps/types';
import { Button } from './Button';
import { label } from './label';
import { COLOR } from './palette';
import { drawWalls } from './WorldView';

const CARD = { w: 330, h: 236, step: 366 } as const;
const PREVIEW_SCALE = 0.19;

/** One card with a small picture per map. */
export class MapPicker {
  private readonly cards: { id: string; button: Button; extras: Phaser.GameObjects.GameObject[] }[];
  private readonly frame: Phaser.GameObjects.Rectangle;

  /** `x` and `y` are the middle of the row of cards. */
  constructor(scene: Phaser.Scene, private readonly x: number, y: number, onPick: (mapId: string) => void) {
    this.cards = MAPS.map((map, i) => {
      const middle = this.cardX(i);
      const top = y - CARD.h / 2;
      const button = new Button(scene, middle, y, CARD.w, CARD.h, '', () => onPick(map.id), { name: `map ${map.id}` });
      const picture = scene.add.graphics().setDepth(21).setScale(PREVIEW_SCALE)
        .setPosition(middle - (map.width * PREVIEW_SCALE) / 2, top + 13);
      drawPreview(picture, map);
      const name = label(scene, middle, top + 210, 30, map.name).setDepth(21);
      return { id: map.id, button, extras: [picture, name] };
    });
    this.frame = scene.add.rectangle(x, y, CARD.w, CARD.h).setStrokeStyle(6, COLOR.white).setDepth(22);
  }

  select(mapId: string): void {
    this.frame.setX(this.cardX(this.cards.findIndex((card) => card.id === mapId)));
  }

  setVisible(visible: boolean): void {
    this.frame.setVisible(visible);
    for (const { button, extras } of this.cards) {
      button.setVisible(visible);
      for (const item of extras) (item as Phaser.GameObjects.Text).setVisible(visible);
    }
  }

  private cardX(index: number): number {
    return this.x + (index - (MAPS.length - 1) / 2) * CARD.step;
  }
}

/** In map units. Shapes are larger than in the game, so that they can still be recognised. */
function drawPreview(g: Phaser.GameObjects.Graphics, map: MapData): void {
  g.fillStyle(COLOR.floor, 1).fillRect(0, 0, map.width, map.height);
  g.fillStyle(COLOR.white, 0.25).fillCircle(map.site.x, map.site.y, map.site.r);
  g.lineStyle(12, COLOR.white, 0.9).strokeCircle(map.site.x, map.site.y, map.site.r);
  drawWalls(g, map);
  g.fillStyle(COLOR.danger, 1);
  for (const { x, y } of map.guards) {
    const s = 38;
    g.fillTriangle(x - s, y, x + s, y, x, y - s).fillTriangle(x - s, y, x + s, y, x, y + s);
  }
  g.fillStyle(0x38b6ff, 1).fillCircle(map.spawn.x, map.spawn.y, 34);
}
