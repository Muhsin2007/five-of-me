import { DEFAULT_NICK } from '../board/nick';
import { seconds } from '../board/text';
import type { Run } from '../board/types';
import { SHARE } from '../config';
import { MOST_STARS, starsOf } from '../goals/stars';
import { getMap, levelTitle } from '../maps';
import type { MapData } from '../maps/types';
import { FONT, type Weight } from '../render/fonts';
import { COLOR, SECONDARY, TEXT, css, memberColor } from '../render/palette';
import { routesOf } from './routes';

/** Distance of everything from the edges. */
const EDGE = 48;
/** The words stand on the left, the map on the right. */
const MAP_WIDTH = 704;
const COLUMN = SHARE.picture.width - MAP_WIDTH - 3 * EDGE + 8;
/** Width of the last member's route in map units, and what every earlier one has more. */
const LINE = 8;
const WIDER = 8;
/** No text of this many characters fits, so longer ones are cut before measuring. */
const MOST = 80;

/** A win as a picture for friends: the map with everybody's route, the result, the nick and the stars. */
export function drawPicture(run: Run, title: string | null): HTMLCanvasElement {
  const { width, height } = SHARE.picture;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  g.fillStyle = css(COLOR.background);
  g.fillRect(0, 0, width, height);

  write(g, 'Five of Me', 78, 40, 700);
  write(g, levelTitle(run.mapId), 128, 30, 500, SECONDARY);
  write(g, seconds(run.timeTicks), 252, 150, 700);
  write(g, `Won with ${run.members} of me`, 352, 42);
  drawStars(g, starsOf(run), 412);
  if (title) write(g, title, 470, 34, 500, SECONDARY);
  if (run.nick !== DEFAULT_NICK) write(g, run.nick, 552, 64, 700);

  const map = getMap(run.mapId);
  const scale = MAP_WIDTH / map.width;
  g.save();
  g.translate(width - EDGE - MAP_WIDTH, (height - map.height * scale) / 2);
  g.scale(scale, scale);
  drawMap(g, map);
  drawRoutes(g, run);
  g.restore();
  return canvas;
}

/** One line at the left edge. A text that is too wide gets smaller, and in the end shorter. */
function write(g: CanvasRenderingContext2D, text: string, y: number, size: number, weight: Weight = 500, color = TEXT): void {
  const setSize = (px: number): void => { g.font = `${weight} ${px}px ${FONT}`; };
  let shown = text.length > MOST ? `${text.slice(0, MOST)}...` : text;
  setSize(size);
  const smallest = Math.max(28, size / 2);
  setSize(Math.max(smallest, Math.min(size, Math.floor((size * COLUMN) / g.measureText(shown).width))));
  for (let length = shown.length - 1; g.measureText(shown).width > COLUMN && length > 0; length--) {
    shown = `${text.slice(0, length)}...`;
  }
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.fillText(shown, EDGE, y);
}

function drawStars(g: CanvasRenderingContext2D, count: number, y: number): void {
  const size = 18;
  for (let i = 0; i < MOST_STARS; i++) {
    const x = EDGE + size + i * (2 * size + 6);
    g.beginPath();
    for (let corner = 0; corner < 10; corner++) {
      const r = corner % 2 === 0 ? size : size * 0.45;
      const angle = (corner * Math.PI) / 5 - Math.PI / 2;
      g.lineTo(x + r * Math.cos(angle), y + r * Math.sin(angle));
    }
    g.closePath();
    g.fillStyle = TEXT;
    g.strokeStyle = SECONDARY;
    g.lineWidth = 2;
    if (i < count) g.fill();
    else g.stroke();
  }
}

/** The same flat shapes as in the level grid. */
function drawMap(g: CanvasRenderingContext2D, map: MapData): void {
  g.fillStyle = css(COLOR.floor);
  g.fillRect(0, 0, map.width, map.height);
  g.strokeStyle = css(COLOR.text);
  g.lineWidth = 8;
  for (const { x, y, r } of map.sites) circle(g, x, y, r).stroke();
  g.fillStyle = css(COLOR.wall);
  for (const { x, y, w, h } of map.walls) g.fillRect(x, y, w, h);
  g.fillStyle = css(COLOR.enemy);
  for (const { x, y } of map.guards) {
    g.beginPath();
    for (const [dx, dy] of [[0, -28], [28, 0], [0, 28], [-28, 0]] as const) g.lineTo(x + dx, y + dy);
    g.fill();
  }
}

/**
 * A full mark where a member stood at the end, a cross where one fell. Members often walk the same way, so
 * an earlier one has a wider line: the later ones never cover it.
 */
function drawRoutes(g: CanvasRenderingContext2D, run: Run): void {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const routes = routesOf(run);
  routes.forEach(({ points }, i) => {
    g.strokeStyle = css(memberColor(i));
    g.lineWidth = LINE + (routes.length - 1 - i) * WIDER;
    g.beginPath();
    for (const { x, y } of points) g.lineTo(x, y);
    g.stroke();
  });
  g.lineWidth = LINE;
  routes.forEach(({ points, alive }, i) => {
    g.strokeStyle = g.fillStyle = css(memberColor(i));
    const { x, y } = points.at(-1)!;
    if (alive) return circle(g, x, y, 22).fill();
    g.beginPath();
    for (const d of [-16, 16]) {
      g.moveTo(x - 16, y - d);
      g.lineTo(x + 16, y + d);
    }
    g.stroke();
  });
}

function circle(g: CanvasRenderingContext2D, x: number, y: number, r: number): CanvasRenderingContext2D {
  g.beginPath();
  g.arc(x, y, r, 0, 2 * Math.PI);
  return g;
}
