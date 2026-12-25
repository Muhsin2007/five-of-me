/**
 * Looks for a won run for every title on every level and keeps them for the tests.
 *
 *   npm run titles               all levels
 *   npm run titles -- alarm      one level
 *
 * Recordings that still earn their title stay. Only the missing ones are searched, first with the bots that
 * play like people and then with the planner. Each search has a time limit, so a title without a
 * run is not proven to be impossible.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { packRun, unpackRun, type PackedRun } from '../src/board/demos';
import { recordRun, verifyRun } from '../src/board/record';
import type { Run } from '../src/board/types';
import { SIM } from '../src/config';
import { TITLES, deservedBy, type TitleId } from '../src/goals/titles';
import { MAPS } from '../src/maps';
import type { MapData } from '../src/maps/types';
import { resimulate } from '../src/replay/resimulate';
import type { Input } from '../src/sim/types';
import { SKILLS, makeRandom, playRun } from './bots';
import { search, type Wish } from './planner';

const FILE = 'tests/title-runs.json';
const BOT_RUNS = 1500;
const SEARCH_MS = 60_000;
const WISHES: Record<TitleId, Wish> = {
  'lone-wolf': {}, 'perfect-team': { allAlive: true }, mastermind: { dead: true }, pacifist: { peaceful: true }, ghost: { unnoticed: true },
};

type Found = Record<string, Partial<Record<TitleId, Run>>>;

const about = (map: MapData, title: TitleId): { id: string; createdAt: number; source: 'demo' } =>
  ({ id: `title-${map.id}-${title}`, createdAt: 0, source: 'demo' });

function fromRounds(map: MapData, title: TitleId, rounds: Input[][]): Run | null {
  const run = verifyRun(recordRun(resimulate(map, rounds), about(map, title)));
  return deservedBy(run).includes(title) ? run : null;
}

function askBots(map: MapData, found: Partial<Record<TitleId, Run>>): void {
  for (const skill of SKILLS) {
    for (let seed = 1; seed <= BOT_RUNS; seed++) {
      const { run } = playRun(map, skill, makeRandom(seed));
      if (run.sim.outcome !== 'won') continue;
      for (const title of deservedBy(recordRun(run, about(map, 'ghost')))) found[title] ??= recordRun(run, about(map, title));
    }
  }
}

/** Round after round, each planned with the clones of the rounds before. */
function askPlanner(map: MapData, title: TitleId): Run | null {
  const wish = WISHES[title];
  const end = Date.now() + SEARCH_MS;
  for (let seed = 1; Date.now() < end; seed++) {
    const random = makeRandom(seed * 7919);
    // Four rounds of waiting at the start leave the team complete and out of the way.
    const wait: Input[] = Array.from({ length: SIM.roundTicks }, () => ({ ...map.spawn, fire: false }));
    let clones: Input[][] = title === 'perfect-team' ? Array.from({ length: SIM.maxMembers - 1 }, () => wait) : [];
    for (let round = clones.length + 1; round <= SIM.maxMembers && Date.now() < end; round++) {
      const site = (round - 1) % map.sites.length;
      const { wins, losses } = search(map, clones, wish, random, { width: 300, site });
      const run = wins[0] && fromRounds(map, title, [...clones, wins[0].inputs]);
      if (run) return run;
      if (losses.length === 0) break;
      const next = losses[Math.floor(random() ** 2 * Math.min(losses.length, 8))]!;
      clones = [...clones, next.inputs];
    }
  }
  return null;
}

const found: Found = {};
if (existsSync(FILE)) {
  for (const packed of JSON.parse(readFileSync(FILE, 'utf8')) as PackedRun[]) {
    const run = unpackRun(packed);
    const title = TITLES.find(({ id }) => run.id === `title-${run.mapId}-${id}`);
    try {
      if (title && deservedBy(verifyRun(run)).includes(title.id)) (found[run.mapId] ??= {})[title.id] = run;
    } catch {
      console.log(`${packed.id} no longer fits the rules`);
    }
  }
}

const asked = process.argv.slice(2);
for (const map of MAPS.filter(({ id }) => asked.length === 0 || asked.includes(id))) {
  const runs = found[map.id] ??= {};
  const open = (): TitleId[] => TITLES.map(({ id }) => id).filter((id) => !runs[id] && !(id === 'lone-wolf' && map.sites.length > 1));
  if (open().length > 0) askBots(map, runs);
  for (const title of open()) {
    const run = askPlanner(map, title);
    if (run) runs[title] = run;
  }
  console.log(`${map.id.padEnd(13)} ${TITLES.filter(({ id }) => runs[id]).length} titles${open().length > 0 ? `, no run for ${open().join(', ')}` : ''}`);
}
const all = MAPS.flatMap(({ id }) => TITLES.flatMap((title) => found[id]?.[title.id] ?? []));
writeFileSync(FILE, `${JSON.stringify(all.map(packRun), null, 2)}\n`);
console.log(`Wrote ${all.length} runs to ${FILE}`);
