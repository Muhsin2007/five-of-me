/**
 * Records the 5 sample runs that ship with the game. They are played by a bot,
 * not by people, and every one of them passes the same verification as a
 * player's run. Run this again after any change to SIM or to a map.
 *
 * Run: npm run demos
 */
import { writeFileSync } from 'node:fs';
import { packRun } from '../src/board/demos';
import { compareRuns } from '../src/board/ranking';
import { recordRun, verifyRun } from '../src/board/record';
import { describeResult } from '../src/board/text';
import type { Run } from '../src/board/types';
import { MAPS } from '../src/maps';
import { SKILLS, makeRandom, playRun } from './bots';

const OUT = 'src/board/demo-runs.json';
const ATTEMPTS = 400;
const COUNT = 5;

const map = MAPS[0]!;
const skill = SKILLS.find((s) => s.name === 'average')!;
const createdAt = Date.now();

const played: Run[] = [];
for (let seed = 1; seed <= ATTEMPTS; seed++) {
  const run = playRun(map, skill, makeRandom(seed));
  played.push(recordRun(run, { id: `demo-${seed}`, createdAt, source: 'demo' }));
}

/** A typical run, not the best one: the board should be possible to beat. */
function typical(runs: Run[]): Run[] {
  const sorted = runs.sort(compareRuns);
  return sorted.length > 0 ? [sorted[sorted.length >> 1]!] : [];
}

// One example of every team size that won, then lost runs until there are five.
const wins = [1, 2, 3, 4, 5].flatMap((n) => typical(played.filter((r) => r.won && r.members === n)));
const chosen = wins.slice(-(COUNT - 1));
const losses = played.filter((r) => !r.won).sort(compareRuns);
for (let i = 1; chosen.length < COUNT; i++) chosen.push(losses[Math.floor((losses.length * i) / COUNT)]!);

const demos = chosen.sort(compareRuns).map((run, i) => verifyRun({ ...run, nick: `BT${i + 1}` }));
writeFileSync(OUT, `${JSON.stringify(demos.map(packRun), null, 2)}\n`);

for (const demo of demos) {
  const bytes = demo.rounds.reduce((sum, round) => sum + round.length, 0);
  console.log(`${demo.nick}  ${describeResult(demo, map.guards.length).padEnd(36)} ${bytes} bytes  ${demo.id}`);
}
console.log(`Wrote ${demos.length} verified demo runs to ${OUT}`);
