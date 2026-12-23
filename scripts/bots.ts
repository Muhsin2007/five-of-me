/** Simple bots that play the game through its real rules. Used by the scripts only. */
import { SIM } from '../src/config';
import type { MapData } from '../src/maps/types';
import { length, lineOfSight } from '../src/sim/geometry';
import { coneCos, kindAt, visionRange } from '../src/sim/kinds';
import { createRun, isLiveAlive, liveIndex, nextRound, stepRun } from '../src/sim/run';
import type { RunState } from '../src/sim/run';
import type { Input } from '../src/sim/types';
import { ROUTES } from './routes';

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

/** A bot that waits for a guard to look away gives up after this many ticks. */
const PATIENCE = 240;

export function makeRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** What the bot remembers from the rounds before. */
interface Memory {
  /** How far it got on every route, from 0 to 1. */
  progress: number[];
  /** How many of its copies stood in each site when their round ended. */
  held: number[];
}

/**
 * People repeat what nearly worked, so the bot mostly returns to its best route.
 * With two sites it goes where it has left fewer copies.
 */
function chooseRoute(map: MapData, { progress, held }: Memory, random: () => number): number {
  const fewest = Math.min(...held);
  const open = ROUTES[map.id]!.flatMap(({ site = 0 }, i) => (held[site] === fewest ? [i] : []));
  const best = open.reduce((a, b) => (progress[b]! > progress[a]! ? b : a));
  return progress[best]! > 0 && random() < 0.65 ? best : open[Math.floor(random() * open.length)]!;
}

/** Whether a shot from (x, y) can hurt this guard: a Shield has to be hit from the side or from behind. */
function isOpen(run: RunState, index: number, x: number, y: number): boolean {
  const g = run.sim.guards[index]!;
  if (kindAt(run.map, index) !== 'shield') return true;
  return (x - g.x) * g.dirX + (y - g.y) * g.dirY < SIM.shieldFrontCos * length(x - g.x, y - g.y);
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
function playRound(run: RunState, skill: Skill, memory: Memory, random: () => number): number {
  const choice = chooseRoute(run.map, memory, random);
  const { stops: route, site = 0 } = ROUTES[run.map.id]![choice]!;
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
      const enemy = run.sim.guards.findIndex((g, i) => g.alive
        && isOpen(run, i, me.x, me.y)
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
  memory.progress[choice] = Math.max(memory.progress[choice]!, leg / route.length);
  if (isLiveAlive(run) && leg === route.length - 1) memory.held[site]! += 1;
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
  const memory: Memory = { progress: ROUTES[map.id]!.map(() => 0), held: map.sites.map(() => 0) };
  for (;;) {
    const choice = playRound(run, skill, memory, random);
    if (run.finished) return { run, route: ROUTES[map.id]![choice]!.name };
    nextRound(run);
  }
}
