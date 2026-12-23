import type { GuardKind, GuardSpec, MapData } from '../src/maps/types';
import { SIM } from '../src/config';
import { hashState } from '../src/sim/hash';
import { length, lineOfSight } from '../src/sim/geometry';
import { createRun, liveIndex, nextRound, stepRun, type RunState } from '../src/sim/run';
import { step } from '../src/sim/sim';
import type { Input, SimEvent, SimState } from '../src/sim/types';
import { ROUTES } from '../scripts/routes';

// This file also runs in the browser (tests/e2e/harness.ts): no Node or Vitest imports.

/** An empty room: no walls, no guards, spawn on the left, site in a far corner. */
export function makeMap(parts: Partial<MapData> = {}): MapData {
  return {
    id: 'test',
    name: 'Test',
    width: 1600,
    height: 900,
    spawn: { x: 100, y: 450 },
    sites: [{ x: 1500, y: 100, r: 50 }],
    walls: [],
    guards: [],
    ...parts,
  };
}

export function guardAt(x: number, y: number, faceX = -1, faceY = 0, kind?: GuardKind): GuardSpec {
  return { x, y, faceX, faceY, ...(kind && { kind }) };
}

/** Every kind of guard close together, so that shields, long lines and alarms meet each other. */
export const ALL_KINDS: MapData = makeMap({
  id: 'all-kinds',
  sites: [{ x: 560, y: 250, r: 90 }],
  walls: [{ x: 420, y: 250, w: 40, h: 170 }, { x: 420, y: 520, w: 40, h: 170 }, { x: 860, y: 560, w: 200, h: 40 }],
  guards: [
    guardAt(620, 470, -1, 0, 'scout'),
    guardAt(780, 330, -1, 0, 'shield'),
    { ...guardAt(800, 620, 0, 1, 'shield'), patrol: [
      { x: 800, y: 620, faceX: -1, faceY: 0, wait: 40 }, { x: 640, y: 720, faceX: 0, faceY: -1, wait: 60 },
    ] },
    guardAt(1400, 200, -1, 0.06, 'sniper'),
    guardAt(1000, 250, 0, 1),
    guardAt(1300, 700, -1, -1, 'scout'),
  ],
});

/** Teleport a member. Tests use it to set up a situation without walking there. */
export function place(state: SimState, member: number, x: number, y: number): void {
  const m = state.members[member]!;
  m.x = x;
  m.y = y;
}

export const go = (x: number, y: number): Input => ({ x, y, fire: false });
export const fire = (x: number, y: number): Input => ({ x, y, fire: true });

/** The input of a member that does not move: the cursor is on the member itself. */
export function stay(state: SimState, member = 0): Input {
  const m = state.members[member]!;
  return go(m.x, m.y);
}

export type Timed<T extends SimEvent['type']> = Extract<SimEvent, { type: T }> & { tick: number };

/** Steps a state and keeps every event together with the tick it happened on. */
export class Stepper {
  readonly log: (SimEvent & { tick: number })[] = [];

  constructor(readonly state: SimState) {}

  /** Members without an entry in the inputs of a tick stand still. */
  run(ticks: number, inputs: (state: SimState) => (Input | null | undefined)[] = () => []): this {
    for (let i = 0; i < ticks; i++) {
      const given = inputs(this.state);
      const all = this.state.members.map((_, k) => {
        const input = given[k];
        return input === undefined ? stay(this.state, k) : input;
      });
      step(this.state, all);
      for (const e of this.state.events) this.log.push({ ...e, tick: this.state.tick });
    }
    return this;
  }

  events<T extends SimEvent['type']>(type: T): Timed<T>[] {
    return this.log.filter((e) => e.type === type) as unknown as Timed<T>[];
  }
}

/** Integer linear congruential generator, identical in every engine. */
export class Lcg {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
    this.int(1);
  }

  /** Integer in [0, n). */
  int(n: number): number {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return (this.state >>> 16) % n;
  }

  /** Integer in [low, high]. */
  between(low: number, high: number): number {
    return low + this.int(high - low + 1);
  }
}

/** With two sites the rounds take turns, so that both of them are held in the end. */
const siteOf = (map: MapData, round: number) => map.sites[round % map.sites.length]!;

/**
 * The inputs of one round: walk to somewhere useful, stop and hold fire at a
 * guard post, repeat. All rounds of a run open by attacking the same guard, so
 * that clones distract it for each other. The script never looks at the
 * simulation: two engines get the same inputs even if their simulations differ.
 */
export function roundScript(map: MapData, seed: number, round: number): Input[] {
  const rng = new Lcg(Math.imul(seed, 7919) + round);
  const site = siteOf(map, round);
  const inputs: Input[] = [];

  const push = (ticks: number, x: number, y: number, shooting: boolean): void => {
    for (let i = 0; i < ticks && inputs.length < SIM.roundTicks; i++) {
      // The hand holding the mouse is never perfectly still.
      const px = Math.max(0, Math.min(map.width, x + rng.between(-2, 2)));
      const py = Math.max(0, Math.min(map.height, y + rng.between(-2, 2)));
      inputs.push({ x: px, y: py, fire: shooting });
    }
  };

  const attack = (post: { readonly x: number; readonly y: number }, walkTicks: number, fireTicks: number): void => {
    push(walkTicks, post.x + rng.between(-60, 60), post.y + rng.between(-60, 60), false);
    push(fireTicks, post.x, post.y, true);
  };

  if (map.guards.length > 0) {
    attack(map.guards[seed % map.guards.length]!, rng.between(80, 200), rng.between(60, 120));
  }
  while (inputs.length < SIM.roundTicks) {
    const plan = rng.int(10);
    const post = map.guards.length > 0 ? map.guards[rng.int(map.guards.length)]! : site;
    if (plan < 5) {
      attack(post, rng.between(20, 110), rng.between(14, 60));
    } else if (plan < 7) {
      push(rng.between(40, 160), site.x + rng.between(-60, 60), site.y + rng.between(-60, 60), false);
    } else {
      push(rng.between(20, 90), rng.int(map.width + 1), rng.int(map.height + 1), false);
    }
  }
  return inputs;
}

/** Ticks a guard has to be in the open before an alert player shoots at it. */
const REACTION_TICKS = 6;

/**
 * Plays a whole seeded run, one tick per call of advance(). Odd seeds follow
 * their script blindly. Even seeds are alert: they interrupt the script to shoot
 * at a guard in the open, and follow a route to a site in between, so they get
 * further.
 */
export class ScriptedRun {
  readonly run: RunState;
  /** State hash after every tick of every round. */
  readonly hashes: string[] = [];
  readonly seen = { deaths: 0, kills: 0, holds: 0 };
  private script: Input[];
  private inTheOpen = 0;
  /** The next place on the route of this round. */
  private stop = 0;

  constructor(
    map: MapData,
    private readonly seed: number,
    private readonly edit: (input: Input, round: number, tick: number) => Input = (i) => i,
  ) {
    this.run = createRun(map);
    this.script = roundScript(map, seed, 1);
  }

  /** Returns false once the run is over. */
  advance(): boolean {
    const { run } = this;
    if (run.finished) return false;
    if (run.sim.outcome !== 'running') {
      nextRound(run);
      this.stop = 0;
      this.script = roundScript(run.map, this.seed, run.round);
    }
    const tick = run.sim.tick;
    stepRun(run, this.edit(this.react(this.script[tick]!), run.round, tick));
    this.hashes.push(hashState(run.sim));
    for (const e of run.sim.events) {
      if (e.type === 'memberDied') this.seen.deaths += 1;
      if (e.type === 'guardDied') this.seen.kills += 1;
      if (e.type === 'hold') this.seen.holds += 1;
    }
    return true;
  }

  private react(scripted: Input): Input {
    if (this.seed % 2 === 1) return scripted;
    const { sim, map } = this.run;
    const me = sim.members[liveIndex(this.run)]!;
    const guard = sim.guards.find((g) => g.alive
      && length(g.x - me.x, g.y - me.y) < SIM.memberShotRange
      && lineOfSight(me.x, me.y, g.x, g.y, map.walls));
    this.inTheOpen = guard ? this.inTheOpen + 1 : 0;
    if (guard && this.inTheOpen > REACTION_TICKS) return fire(Math.round(guard.x), Math.round(guard.y));
    // The scripted cursor pulls the walk off the straight line, around walls.
    if (sim.tick % 180 < 70) return go(scripted.x, scripted.y);
    const site = siteOf(map, this.run.round);
    const routes = (ROUTES[map.id] ?? []).filter((r) => map.sites[r.site ?? 0] === site);
    const stops = routes[(this.seed / 2 + this.run.round) % Math.max(1, routes.length)]?.stops ?? [];
    const next = stops[this.stop];
    if (!next) return go(site.x, site.y);
    if (length(next[0] - me.x, next[1] - me.y) < 40) this.stop += 1;
    return go(next[0], next[1]);
  }

  finish(): this {
    while (this.advance());
    return this;
  }
}

/** One hash over a list of hashes (FNV-1a over their characters). */
export function rollingHash(hashes: readonly string[]): string {
  let h = 0x811c9dc5;
  for (const text of hashes) {
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export interface RunDigest {
  map: string;
  seed: number;
  ticks: number;
  final: string;
  rolling: string;
}

export const DIGEST_SEEDS = 20;

/** What the browsers and Node have to agree on. */
export function digestRuns(maps: readonly MapData[]): RunDigest[] {
  return maps.flatMap((map) =>
    Array.from({ length: DIGEST_SEEDS }, (_, i) => {
      const { hashes } = new ScriptedRun(map, i + 1).finish();
      return {
        map: map.id,
        seed: i + 1,
        ticks: hashes.length,
        final: hashes[hashes.length - 1]!,
        rolling: rollingHash(hashes),
      };
    }),
  );
}
