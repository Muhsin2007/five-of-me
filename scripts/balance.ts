/**
 * Balance probe: simple bots play many runs and we count who wins, and when.
 * A bot is not a human. Use the numbers to compare maps and settings, not to
 * predict real visitors.
 *
 * Run: npm run balance
 * Try numbers without editing config.ts: npm run balance -- '{"guardAimTicks":30}'
 */
import { SIM } from '../src/config';
import { MAPS } from '../src/maps';
import type { MapData } from '../src/maps/types';
import { length, lineOfSight } from '../src/sim/geometry';
import { createRun, isLiveAlive, liveIndex, nextRound, stepRun } from '../src/sim/run';
import type { RunState } from '../src/sim/run';
import type { Input } from '../src/sim/types';

interface Skill {
  name: string;
  /** Ticks between seeing a guard and pressing the button. */
  reaction: number;
  /** Largest aiming error in map units. */
  aimError: number;
}

const SKILLS: Skill[] = [
  { name: 'novice', reaction: 24, aimError: 45 },
  { name: 'average', reaction: 16, aimError: 28 },
  { name: 'strong', reaction: 10, aimError: 14 },
];

const ROUTES: Record<string, [number, number][][]> = {
  'three-lanes': [
    [[315, 100], [560, 150], [700, 190], [960, 190], [1000, 200], [1200, 200], [1260, 450]],
    [[420, 450], [600, 350], [780, 350], [950, 450], [1150, 450], [1260, 450]],
    [[420, 450], [600, 550], [780, 550], [950, 450], [1150, 450], [1260, 450]],
    [[315, 800], [560, 750], [660, 710], [960, 710], [1200, 640], [1260, 450]],
  ],
};

function makeRandom(seed: number): () => number {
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

function playRound(run: RunState, skill: Skill, progress: number[], random: () => number): void {
  const choice = chooseRoute(progress, random);
  const route = ROUTES[run.map.id]![choice]!;
  // Later rounds: sometimes let the clones go first.
  const delay = run.round > 1 ? Math.floor(random() * 60) : 0;
  let leg = 0;
  let seen = -1;
  let seenFor = 0;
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
        error = newError();
      }
      seenFor += 1;
      if (enemy >= 0 && seenFor > skill.reaction) {
        const g = run.sim.guards[enemy]!;
        // Every further shot is a fresh attempt at aiming.
        if ((seenFor - skill.reaction) % SIM.memberFireIntervalTicks === 0) error = newError();
        input = { x: Math.round(g.x + error[0]), y: Math.round(g.y + error[1]), fire: true };
      } else if (run.sim.tick >= delay) {
        const [x, y] = route[leg]!;
        if (length(x - me.x, y - me.y) < 25 && leg < route.length - 1) leg += 1;
        input = { x, y, fire: false };
      }
    }
    stepRun(run, input);
  }
  progress[choice] = Math.max(progress[choice]!, leg);
}

function probe(map: MapData, skill: Skill, runs: number): void {
  const random = makeRandom(20260112);
  const wins = [0, 0, 0, 0, 0];
  const seconds: number[] = [];
  for (let n = 0; n < runs; n++) {
    const run = createRun(map);
    const progress = ROUTES[map.id]!.map(() => 0);
    for (;;) {
      playRound(run, skill, progress, random);
      if (run.finished) break;
      nextRound(run);
    }
    if (run.sim.outcome === 'won') {
      wins[run.round - 1]! += 1;
      seconds.push(run.sim.tick / SIM.tickRate);
    }
  }
  seconds.sort((a, b) => a - b);
  const total = wins.reduce((a, b) => a + b, 0);
  const share = wins.map((w) => `${((w / runs) * 100).toFixed(1)}%`.padStart(6)).join(' ');
  const median = seconds[seconds.length >> 1]?.toFixed(2) ?? '-';
  console.log(
    `${map.id.padEnd(14)} ${skill.name.padEnd(8)} total ${((total / runs) * 100).toFixed(1)}%`
    + `  won with 1..5: ${share}  median win ${median} s  best ${seconds[0]?.toFixed(2) ?? '-'} s`,
  );
}

const override: unknown = JSON.parse(process.argv[2] ?? '{}');
Object.assign(SIM, override);
for (const map of MAPS) for (const skill of SKILLS) probe(map, skill, 1500);
