/**
 * Looks for a round that a map and the clones so far allow, by trying many ways to move at once. The bots
 * play like people; this one plays with a plan, so it can tell whether something is possible at all.
 */
import { SIM } from '../src/config';
import type { MapData } from '../src/maps/types';
import { length, lineOfSight } from '../src/sim/geometry';
import { createState, step } from '../src/sim/sim';
import type { Input, SimState } from '../src/sim/types';

export interface Wish {
  /** No member fires a shot. */
  peaceful?: boolean;
  /** No enemy notices a member. */
  unnoticed?: boolean;
  /** The live player is dead when the round is won. */
  dead?: boolean;
  /** Everybody is alive when the round is won. */
  allAlive?: boolean;
}

interface Node {
  sim: SimState;
  parent: Node | null;
  inputs: Input[];
}

export interface Plan {
  won: boolean;
  inputs: Input[];
  sim: SimState;
}

const DIRECTIONS = 16;

function copy(sim: SimState): SimState {
  return {
    ...sim, members: sim.members.map((m) => ({ ...m })), guards: sim.guards.map((g) => ({ ...g })), events: [],
  };
}

/** Walking distance from every cell to a site, around the walls. */
function distances(map: MapData, site: number): (x: number, y: number) => number {
  const size = 20;
  const columns = Math.ceil(map.width / size);
  const rows = Math.ceil(map.height / size);
  const far = new Float64Array(columns * rows).fill(Infinity);
  const free = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < columns && r < rows
    && !map.walls.some((w) => length(
      (c + 0.5) * size - Math.max(w.x, Math.min((c + 0.5) * size, w.x + w.w)),
      (r + 0.5) * size - Math.max(w.y, Math.min((r + 0.5) * size, w.y + w.h)),
    ) < SIM.memberRadius);
  const { x, y } = map.sites[site]!;
  let edge = [Math.floor(y / size) * columns + Math.floor(x / size)];
  far[edge[0]!] = 0;
  for (let d = 1; edge.length > 0; d++) {
    const next: number[] = [];
    for (const cell of edge) {
      const c = cell % columns;
      const r = Math.floor(cell / columns);
      for (const [cc, rr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as const) {
        if (!free(cc, rr) || far[rr * columns + cc] !== Infinity) continue;
        far[rr * columns + cc] = d * size;
        next.push(rr * columns + cc);
      }
    }
    edge = next;
  }
  return (px, py) => far[Math.floor(py / size) * columns + Math.floor(px / size)] ?? Infinity;
}

/** Goes on with one decision. Null if the wish cannot come true any more. */
function play(node: Node, clones: readonly Input[][], wish: Wish, decide: (sim: SimState) => Input, ticks: number): Node | null {
  const sim = copy(node.sim);
  const live = sim.members.length - 1;
  const inputs: Input[] = [];
  for (let t = 0; t < ticks && sim.outcome === 'running'; t++) {
    let input: Input | null = null;
    if (sim.members[live]!.alive) {
      input = decide(sim);
      inputs.push(input);
    }
    step(sim, [...clones.map((c) => c[sim.tick] ?? null), input]);
    for (const e of sim.events) {
      if (wish.peaceful && e.type === 'shot' && e.by === 'member') return null;
      if (wish.unnoticed && e.type === 'lock') return null;
      if (wish.allAlive && e.type === 'memberDied') return null;
    }
  }
  return { sim, parent: node, inputs };
}

function plan(node: Node, won: boolean): Plan {
  const parts: Input[][] = [];
  for (let n: Node | null = node; n; n = n.parent) parts.push(n.inputs);
  return { won, inputs: parts.reverse().flat(), sim: node.sim };
}

export interface Options {
  /** How many plans go on after every decision. */
  width?: number;
  /** The site to walk to. */
  site?: number;
  /** Stop after this many wins. */
  enough?: number;
  /** Ticks of one decision. */
  step?: number;
  /** Size of a cell in which only one plan goes on. */
  cell?: number;
}

export interface Search {
  /** Rounds that win and grant the wish, the fastest first. */
  wins: Plan[];
  /** Rounds that were lost, for the next clone: the most useful first. */
  losses: Plan[];
}

export function search(
  map: MapData, clones: readonly Input[][], wish: Wish, random: () => number, options: Options = {},
): Search {
  const { width = 800, site = 0, enough = 1, step: ticks = 12, cell = 24 } = options;
  const far = distances(map, site);
  const live = clones.length;
  let layer: Node[] = [{ sim: createState(map, live + 1), parent: null, inputs: [] }];
  const wins: Plan[] = [];
  const losses = new Map<string, Plan>();
  const isHeld = ({ members }: SimState): boolean => {
    const m = members[live]!;
    return m.alive && length(m.x - map.sites[site]!.x, m.y - map.sites[site]!.y) < map.sites[site]!.r;
  };
  const value = (sim: SimState): number => {
    const m = sim.members[live]!;
    return sim.capture + 40 * sim.kills + (isHeld(sim) ? 150 : 0) - Math.min(2000, far(m.x, m.y)) / 10;
  };
  const over = (node: Node): void => {
    if (node.sim.outcome === 'won') {
      if (!wish.dead || !node.sim.members[live]!.alive) wins.push(plan(node, true));
      return;
    }
    const key = `${node.sim.guards.map((g) => Number(g.alive)).join('')} ${Math.floor(node.sim.capture / 30)} ${isHeld(node.sim)}`;
    const known = losses.get(key);
    if (!known || value(node.sim) > value(known.sim)) losses.set(key, plan(node, false));
  };
  while (layer.length > 0 && wins.length < enough) {
    const next = new Map<string, Node>();
    for (const node of layer) {
      const me = node.sim.members[live]!;
      if (!me.alive) {
        const end = play(node, clones, wish, () => ({ x: 0, y: 0, fire: false }), SIM.roundTicks);
        if (end) over(end);
        continue;
      }
      const { x, y } = me;
      const decisions: ((sim: SimState) => Input)[] = [() => ({ x: Math.round(x), y: Math.round(y), fire: false })];
      for (let d = 0; d < DIRECTIONS; d++) {
        const a = (d / DIRECTIONS) * 2 * Math.PI;
        // The mouse never leaves the map.
        const at = (far: number): Input => ({ x: Math.round(x + far * Math.cos(a)), y: Math.round(y + far * Math.sin(a)), fire: false });
        const to = [200, 100, 50].map(at).find((p) => p.x >= 0 && p.y >= 0 && p.x <= map.width && p.y <= map.height);
        if (to) decisions.push(() => to);
      }
      if (!wish.peaceful) {
        node.sim.guards.forEach((g, i) => {
          if (!g.alive || length(g.x - x, g.y - y) > SIM.memberShotRange || !lineOfSight(x, y, g.x, g.y, map.walls)) return;
          decisions.push(({ guards }) => ({ x: Math.round(guards[i]!.x), y: Math.round(guards[i]!.y), fire: true }));
        });
      }
      for (const decide of decisions) {
        const child = play(node, clones, wish, decide, ticks);
        if (!child) continue;
        if (child.sim.outcome !== 'running') {
          over(child);
          continue;
        }
        const { members, guards, capture } = child.sim;
        const m = members[live]!;
        const key = [
          Math.floor(m.x / cell), Math.floor(m.y / cell), Math.floor(capture / 12), Math.min(m.stillTicks, 12) >> 2,
          members.map((o) => Number(o.alive)).join(''), guards.map((g) => (g.alive ? `${g.mode[1]}${g.target}` : '-')).join(''),
        ].join(' ');
        if (!next.has(key)) next.set(key, child);
      }
    }
    layer = [...next.values()];
    if (layer.length > width) {
      // The nearest to winning go on, with some luck so that detours survive.
      const worth = (n: Node): number => {
        const m = n.sim.members[live]!;
        return (m.alive ? far(m.x, m.y) : 300) - 6 * n.sim.capture - 60 * n.sim.kills + 700 * random();
      };
      layer = layer.map((n) => [worth(n), n] as const).sort((a, b) => a[0] - b[0]).slice(0, width).map(([, n]) => n);
    }
  }
  return { wins, losses: [...losses.values()].sort((a, b) => value(b.sim) - value(a.sim)) };
}
