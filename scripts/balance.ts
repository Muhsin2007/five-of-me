/**
 * Balance probe: simple bots play many runs and we count who wins, and when.
 * A bot is not a human. Use the numbers to compare maps and settings, not to
 * predict real visitors.
 *
 * Run: npm run balance
 * Try numbers without editing config.ts: npm run balance -- '{"guardAimTicks":30}'
 * Only some levels: npm run balance -- '{}' shield-wall alarm
 */
import { SIM } from '../src/config';
import { MAPS } from '../src/maps';
import type { MapData } from '../src/maps/types';
import { SKILLS, makeRandom, playRun, type Skill } from './bots';

function probe(map: MapData, skill: Skill, runs: number): void {
  const random = makeRandom(20260112);
  const wins = [0, 0, 0, 0, 0];
  const seconds: number[] = [];
  const ways: Record<string, number> = {};
  for (let n = 0; n < runs; n++) {
    const { run, route } = playRun(map, skill, random);
    if (run.sim.outcome === 'won') {
      wins[run.round - 1]! += 1;
      seconds.push(run.sim.tick / SIM.tickRate);
      ways[route] = (ways[route] ?? 0) + 1;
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
  const byRoute = Object.entries(ways).sort((a, b) => b[1] - a[1]);
  console.log(`${' '.repeat(24)}won by: ${byRoute.map(([way, n]) => `${way} ${Math.round((n / total) * 100)}%`).join(', ')}`);
}

const override: unknown = JSON.parse(process.argv[2] ?? '{}');
Object.assign(SIM, override);
const only = process.argv.slice(3);
for (const map of MAPS.filter(({ id }) => only.length === 0 || only.includes(id))) for (const skill of SKILLS) probe(map, skill, 1500);
