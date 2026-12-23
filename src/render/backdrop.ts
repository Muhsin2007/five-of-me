import type Phaser from 'phaser';
import type { MapData, Rect } from '../maps/types';
import { FLOOR, SITE, WALL, imageOf } from './art';
import { DEPTH } from './palette';

const WALL_SHADOW = { x: 10, y: -16, alpha: 0.45, blur: 10 } as const;

/** Textures of worlds that exist at the same time need different names. */
let count = 0;

/**
 * Everything of a map that never moves, painted once into two pictures: one
 * below the vision cones and the walls above them.
 */
export function createBackdrop(scene: Phaser.Scene, map: MapData): Phaser.GameObjects.Image[] {
  const { textures } = scene;
  return [
    paint(scene, map, DEPTH.floor, (g) => {
      paintFloor(g, textures, map);
      for (const { x, y, r } of map.sites) {
        const size = (textures.get(SITE.key).getSourceImage().width * r) / SITE.circlePx;
        g.drawImage(imageOf(textures, SITE.key), x - size / 2, y - size / 2, size, size);
      }
      paintWallShadows(g, map);
    }),
    paint(scene, map, DEPTH.walls, (g) => {
      for (const wall of map.walls) paintWall(g, imageOf(textures, WALL.key), textures.get(WALL.key).getSourceImage().width, wall);
    }),
  ];
}

function paint(
  scene: Phaser.Scene, map: MapData, depth: number, draw: (g: CanvasRenderingContext2D) => void,
): Phaser.GameObjects.Image {
  const { textures } = scene;
  const key = `backdrop-${++count}`;
  const texture = textures.createCanvas(key, map.width, map.height)!;
  texture.context.imageSmoothingQuality = 'high';
  draw(texture.context);
  texture.refresh();
  const image = scene.add.image(0, 0, key).setOrigin(0).setDepth(depth);
  // Also when the scene shuts down, which destroys its objects without asking anybody.
  image.once('destroy', () => textures.remove(key));
  return image;
}

function paintFloor(g: CanvasRenderingContext2D, textures: Phaser.Textures.TextureManager, map: MapData): void {
  const [dark, light] = FLOOR.keys.map((key) => imageOf(textures, key));
  for (let row = 0; row * FLOOR.step < map.height; row++) {
    for (let column = 0; column * FLOOR.step < map.width; column++) {
      g.drawImage(isLight(column, row) ? light! : dark!, column * FLOOR.step, row * FLOOR.step, FLOOR.step, FLOOR.step);
    }
  }
}

/** Every fourth tile, shifted from row to row. */
function isLight(column: number, row: number): boolean {
  return (column + [0, 2, 3, 1][row % 4]!) % 4 === 0;
}

function paintWallShadows(g: CanvasRenderingContext2D, map: MapData): void {
  g.save();
  g.shadowColor = `rgba(0, 0, 0, ${WALL_SHADOW.alpha})`;
  g.shadowBlur = WALL_SHADOW.blur;
  // The rectangles lie outside of the picture. Only their shadows fall into it.
  g.shadowOffsetX = map.width * 2 + WALL_SHADOW.x;
  g.shadowOffsetY = WALL_SHADOW.y;
  g.beginPath();
  for (const { x, y, w, h } of map.walls) g.rect(x - map.width * 2, y, w, h);
  g.fill();
  g.restore();
}

/** The corners of the picture keep their size, the rest is stretched. */
function paintWall(g: CanvasRenderingContext2D, picture: CanvasImageSource, size: number, { x, y, w, h }: Rect): void {
  const cut = WALL.cornerPx;
  const corner = Math.min(WALL.corner, w / 2, h / 2);
  const from = [0, cut, size - cut, size];
  const toX = [x, x + corner, x + w - corner, x + w];
  const toY = [y, y + corner, y + h - corner, y + h];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const width = toX[i + 1]! - toX[i]!;
      const height = toY[j + 1]! - toY[j]!;
      if (width <= 0 || height <= 0) continue;
      g.drawImage(picture, from[i]!, from[j]!, from[i + 1]! - from[i]!, from[j + 1]! - from[j]!, toX[i]!, toY[j]!, width, height);
    }
  }
}
