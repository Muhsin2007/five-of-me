/** Simple bots that play the game through its real rules. Used by the scripts only. */
import { SIM } from '../src/config';
import type { MapData } from '../src/maps/types';
import { length, lineOfSight } from '../src/sim/geometry';
import { coneCos, kindAt, visionRange } from '../src/sim/kinds';
import { createRun, isLiveAlive, liveIndex, nextRound, stepRun } from '../src/sim/run';
import type { RunState } from '../src/sim/run';
import type { Input } from '../src/sim/types';

export interface Skill {
  name: string;
  /** Usual ticks between seeing a guard and pressing the button. Every fight differs, see playRound. */
  reaction: number;
  /** Largest aiming error in map units. */
  aimError: number;
}

export const SKILLS: Skill[] = [
  { name: 'novice', reaction: 24, aimError: 45 },
  { name: 'average', reaction: 16, aimError: 28 },
  { name: 'strong', reaction: 10, aimError: 14 },
];

/** A place to walk to. With 'look' the bot waits there until no guard watches the next place. */
type Stop = [x: number, y: number, look?: 'look'];

interface Route {
  name: string;
  stops: Stop[];
}

const ROUTES: Record<string, Route[]> = {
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
  timing: [
    { name: 'top', stops: [[150, 560], [150, 270], [400, 200, 'look'], [700, 160], [900, 120, 'look'], [1100, 100], [1400, 230]] },
    { name: 'middle', stops: [[150, 560], [180, 290], [340, 300, 'look'], [350, 400], [680, 375, 'look'], [850, 375], [890, 490], [1100, 520], [1120, 330], [1400, 230]] },
    { name: 'bottom', stops: [[600, 790, 'look'], [850, 740], [880, 570], [1100, 540, 'look'], [1430, 460], [1440, 260]] },
    { name: 'far bottom', stops: [[600, 830, 'look'], [1000, 830], [1370, 780, 'look'], [1500, 450], [1440, 260]] },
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

/** A bot that waits for a guard to look away gives up after this many ticks. */
const PATIENCE = 240;

export function makeRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** People repeat what nearly worked, so the bot mostly returns to its best route. */
function chooseRoute(progress: readonly number[], random: () => number): number {
  const best = progress.indexOf(Math.max(...progress));
  return progress[best]! > 0 && random() < 0.65 ? best : Math.floor(random() * progress.length);
}

/** Whether a living guard could see a member at this place now. */
function isWatched(run: RunState, x: number, y: number): boolean {
  return run.sim.guards.some((g, i) => {
    const kind = kindAt(run.map, i);
    const distance = length(x - g.x, y - g.y);
    return g.alive && distance <= visionRange(kind)
      && (x - g.x) * g.dirX + (y - g.y) * g.dirY >= coneCos(kind) * distance
      && lineOfSight(g.x, g.y, x, y, run.map.walls);
  });
}

/** Plays one round and returns the number of the route. */
function playRound(run: RunState, skill: Skill, progress: number[], random: () => number): number {
  const choice = chooseRoute(progress, random);
  const route = ROUTES[run.map.id]![choice]!.stops;
  // Later rounds: sometimes let the clones go first.
  const delay = run.round > 1 ? Math.floor(random() * 60) : 0;
  let leg = 0;
  let waited = 0;
  let seen = -1;
  let seenFor = 0;
  let reaction = 0;
  let error: [number, number] = [0, 0];
  const newError = (): [number, number] => [
    (random() * 2 - 1) * skill.aimError, (random() * 2 - 1) * skill.aimError,
  ];

  while (run.sim.outcome === 'running') {
    const me = run.sim.members[liveIndex(run)]!;
    let input: Input = { x: Math.round(me.x), y: Math.round(me.y), fire: false };
    if (isLiveAlive(run)) {
      const enemy = run.sim.guards.findIndex((g) => g.alive
        && length(g.x - me.x, g.y - me.y) < SIM.memberShotRange - 10
        && lineOfSight(me.x, me.y, g.x, g.y, run.map.walls));
      if (enemy !== seen) {
        seen = enemy;
        seenFor = 0;
        // Nobody reacts equally fast every time. Fixed times would turn the win rate into a step.
        reaction = Math.round(skill.reaction * (0.6 + 0.8 * random()));
        error = newError();
      }
      seenFor += 1;
      if (enemy >= 0 && seenFor > reaction) {
        const g = run.sim.guards[enemy]!;
        // Every further shot is a fresh attempt at aiming.
        if ((seenFor - reaction) % SIM.memberFireIntervalTicks === 0) error = newError();
        input = { x: Math.round(g.x + error[0]), y: Math.round(g.y + error[1]), fire: true };
      } else if (run.sim.tick >= delay) {
        const [x, y, look] = route[leg]!;
        const next = route[leg + 1];
        if (next && length(x - me.x, y - me.y) < 25) {
          waited += 1;
          if (!look || waited > PATIENCE || !isWatched(run, next[0], next[1])) {
            leg += 1;
            waited = 0;
          }
        }
        input = { x, y, fire: false };
      }
    }
    stepRun(run, input);
  }
  progress[choice] = Math.max(progress[choice]!, leg / route.length);
  return choice;
}

export interface BotRun {
  run: RunState;
  /** The route of the last round. */
  route: string;
}

/** Plays a whole run, up to five rounds. */
export function playRun(map: MapData, skill: Skill, random: () => number): BotRun {
  const run = createRun(map);
  const progress = ROUTES[map.id]!.map(() => 0);
  for (;;) {
    const choice = playRound(run, skill, progress, random);
    if (run.finished) return { run, route: ROUTES[map.id]![choice]!.name };
    nextRound(run);
  }
}
