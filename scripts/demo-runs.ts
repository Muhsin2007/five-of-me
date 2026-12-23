/**
 * Records the 10 sample runs that ship with the game. They are played by a bot,
 * not by people, and every one of them passes the same verification as a
 * player's run. Run this again after any change to SIM or to a map.
 *
 * Run: npm run demos
 */
import { writeFileSync } from 'node:fs';
import { packRun } from '../src/board/demos';
import { isBlockedNick } from '../src/board/nick';
import { compareRuns } from '../src/board/ranking';
import { recordRun, verifyRun } from '../src/board/record';
import { describeResult } from '../src/board/text';
import type { Run } from '../src/board/types';
import { MAPS } from '../src/maps';
import { SKILLS, makeRandom, playRun } from './bots';

const OUT = 'src/board/demo-runs.json';
const ATTEMPTS = 400;
/** The best bot gets the first name. All of them say that they are bots. */
const NAMES = [
  'ROCKETBOT', 'PIXELBOT', 'COMETBOT', 'CAPTAINCLONEBOT', 'MANGOBOT',
  'WAFFLEBOT', 'PANDABOT', 'TURBOSNAILBOT', 'SLEEPYBOT', 'OOPSBOT',
];

const map = MAPS[0]!;
const skill = SKILLS.find((s) => s.name === 'average')!;
const createdAt = Date.now();

const played: Run[] = [];
for (let seed = 1; seed <= ATTEMPTS; seed++) {
  const run = playRun(map, skill, makeRandom(seed));
  played.push(recordRun(run, { id: `demo-${seed}`, createdAt, source: 'demo' }));
}

/** Runs from the middle of the field, not the best ones: the board should be possible to beat. */
function typical(runs: Run[], count: number): Run[] {
  const sorted = [...runs].sort(compareRuns);
  if (sorted.length < count) throw new Error(`Only ${sorted.length} runs to choose ${count} from`);
  return Array.from({ length: count }, (_, i) => sorted[Math.floor((sorted.length * (i + 1)) / (count + 1))]!);
}

// Two winners of every team size that this bot wins with, and two lost runs.
const chosen = [2, 3, 4, 5].flatMap((n) => typical(played.filter((r) => r.won && r.members === n), 2));
chosen.push(...typical(played.filter((r) => !r.won), NAMES.length - chosen.length));

const demos = chosen.sort(compareRuns).map((run, i) => {
  const nick = NAMES[i]!;
  if (isBlockedNick(nick)) throw new Error(`${nick} is not allowed`);
  return verifyRun({ ...run, nick });
});
writeFileSync(OUT, `${JSON.stringify(demos.map(packRun), null, 2)}\n`);

for (const demo of demos) {
  const bytes = demo.rounds.reduce((sum, round) => sum + round.length, 0);
  console.log(`${demo.nick.padEnd(16)} ${describeResult(demo, map.guards.length).padEnd(36)} ${bytes} bytes  ${demo.id}`);
}
console.log(`Wrote ${demos.length} verified demo runs to ${OUT}`);
