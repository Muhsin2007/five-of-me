import { SIM } from '../src/config';
import type { MapData } from '../src/maps/types';
import { length, lineOfSight } from '../src/sim/geometry';

/** A place to walk to. With 'look' the bot waits there until no guard watches the next place. */
export type Stop = [x: number, y: number, look?: 'look'];

export interface Route {
  name: string;
  /** The site that it leads to: the first one if this is left out. */
  site?: number;
  stops: Stop[];
}

/** Sensible ways to play every level, for the bots. */
export const ROUTES: Record<string, Route[]> = {
  'first-steps': [
    { name: 'above', stops: [[545, 300], [900, 370], [1200, 450], [1330, 450]] },
    { name: 'below', stops: [[545, 600], [900, 530], [1200, 450], [1330, 450]] },
    { name: 'top lane', stops: [[500, 220], [840, 110], [960, 110], [1060, 430], [1330, 450]] },
  ],
  'three-lanes': [
    { name: 'top', stops: [[315, 100], [560, 150], [700, 190], [960, 190], [1000, 200], [1200, 200], [1260, 450]] },
    { name: 'middle, above', stops: [[420, 450], [600, 350], [780, 350], [950, 450], [1150, 450], [1260, 450]] },
    { name: 'middle, below', stops: [[420, 450], [600, 550], [780, 550], [950, 450], [1150, 450], [1260, 450]] },
    { name: 'bottom', stops: [[315, 800], [560, 750], [660, 710], [1000, 710], [1200, 660], [1260, 450]] },
  ],
  crossfire: [
    { name: 'left gap', stops: [[620, 720], [625, 560], [720, 470], [800, 420]] },
    { name: 'right gap', stops: [[980, 720], [975, 560], [880, 470], [800, 420]] },
    { name: 'far left', stops: [[330, 720], [300, 600], [440, 520], [440, 230, 'look'], [650, 210], [800, 400]] },
    { name: 'far right', stops: [[1270, 720], [1300, 600], [1160, 520], [1160, 230, 'look'], [950, 210], [800, 400]] },
  ],
  'shield-wall': [
    { name: 'above', stops: [[355, 180], [560, 210], [1010, 215], [1060, 330], [1070, 450], [1330, 450]] },
    { name: 'below', stops: [[355, 720], [700, 690], [1020, 670], [1080, 450], [1330, 450]] },
    { name: 'corridor', stops: [[420, 450], [520, 370], [700, 350], [1050, 400], [1330, 450]] },
  ],
  timing: [
    { name: 'top', stops: [[150, 560], [150, 270], [400, 200, 'look'], [700, 160], [900, 120, 'look'], [1100, 100], [1400, 230]] },
    { name: 'middle', stops: [[150, 560], [180, 290], [340, 300, 'look'], [350, 400], [680, 375, 'look'], [850, 375], [890, 490], [1100, 520], [1120, 330], [1400, 230]] },
    { name: 'bottom', stops: [[600, 790, 'look'], [850, 740], [880, 570], [1100, 540, 'look'], [1430, 460], [1440, 260]] },
    { name: 'far bottom', stops: [[600, 830, 'look'], [1000, 830], [1370, 780, 'look'], [1500, 450], [1440, 260]] },
  ],
  'long-shot': [
    { name: 'far crossing', stops: [[300, 250], [640, 240], [790, 280], [555, 640], [600, 820], [1100, 820], [1390, 770]] },
    { name: 'near crossing', stops: [[445, 70], [640, 240], [900, 240], [1080, 270], [1200, 290], [1110, 620], [1110, 760], [1390, 770]] },
  ],
  alarm: [
    { name: 'top', stops: [[1255, 300, 'look'], [925, 300], [700, 300], [500, 400], [250, 450]] },
    { name: 'bottom', stops: [[1255, 600, 'look'], [925, 600], [700, 600], [500, 500], [250, 450]] },
    { name: 'far top', stops: [[1255, 200, 'look'], [1000, 30], [850, 40], [640, 150], [420, 150], [250, 450]] },
  ],
  'full-house': [
    { name: 'middle', stops: [[1290, 770], [1290, 560], [1150, 560], [950, 400], [720, 440], [580, 440], [250, 320]] },
    { name: 'bottom', stops: [[1290, 770], [1200, 860], [960, 860], [700, 790], [570, 780], [570, 600], [580, 440], [250, 320]] },
    { name: 'top', stops: [[1450, 540], [1300, 280, 'look'], [1100, 260], [740, 140], [560, 150], [250, 320]] },
  ],
  'two-places': [
    { name: 'left outside', stops: [[600, 800, 'look'], [455, 770], [260, 770], [160, 600], [180, 480], [250, 330]] },
    { name: 'left inside', stops: [[620, 640], [500, 480], [380, 480], [250, 330]] },
    { name: 'right outside', site: 1, stops: [[1145, 770], [1340, 770], [1440, 600], [1420, 480], [1350, 330]] },
    { name: 'right inside', site: 1, stops: [[980, 640], [1100, 480], [1220, 480], [1350, 330]] },
  ],
};

/** Stops that a bot cannot reach in a straight line. A stuck bot would make a map look harder than it is. */
export function routeProblems(map: MapData): string[] {
  return ROUTES[map.id]!.flatMap(({ name, stops }) => stops.flatMap(([x, y], i) => {
    const [fromX, fromY] = i > 0 ? stops[i - 1]! : [map.spawn.x, map.spawn.y];
    const inWall = map.walls.some((w) => length(
      x - Math.max(w.x, Math.min(x, w.x + w.w)), y - Math.max(w.y, Math.min(y, w.y + w.h)),
    ) < SIM.memberRadius);
    return inWall || !lineOfSight(fromX, fromY, x, y, map.walls) ? [`${map.id}, ${name}: stop ${i + 1}`] : [];
  }));
}
