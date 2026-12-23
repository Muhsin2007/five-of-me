/**
 * Records the runs that ship with the repository: 3 sample runs per map for the
 * leaderboard, and one won run per map that the tests play again. All of them
 * are played by a bot, not by people, and pass the same verification as a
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
import { MAPS, getMap } from '../src/maps';
import type { MapData } from '../src/maps/types';
import { SKILLS, makeRandom, playRun } from './bots';

const DEMOS = 'src/board/demo-runs.json';
const WINS = 'tests/winning-runs.json';
const ATTEMPTS = 400;
/** The best bot of a map gets the first name. All of them say that they are bots. */
const NAMES: Record<string, string[]> = {
  'first-steps': ['COMETBOT', 'WAFFLEBOT', 'STUMBLEBOT'],
  'three-lanes': ['ROCKETBOT', 'PIXELBOT', 'OOPSBOT'],
  crossfire: ['CAPTAINCLONEBOT', 'MANGOBOT', 'WHOOPSBOT'],
  'shield-wall': ['SNEAKYBOT', 'PANCAKEBOT', 'BONKBOT'],
  timing: ['TICKTOCKBOT', 'TURBOSNAILBOT', 'TOOLATEBOT'],
  'long-shot': ['ZIGZAGBOT', 'PANDABOT', 'STANDSTILLBOT'],
  alarm: ['TIPTOEBOT', 'NOODLEBOT', 'LOUDBOT'],
  'full-house': ['MAESTROBOT', 'BISCUITBOT', 'SLEEPYBOT'],
  'two-places': ['TWINBOT', 'MIRRORBOT', 'LONELYBOT'],
};

const skill = SKILLS.find((s) => s.name === 'average')!;
const createdAt = Date.now();

/** The run from the middle of the field, not the best one: the board should be possible to beat. */
function typical(runs: Run[], what: string): Run {
  if (runs.length === 0) throw new Error(`The bot has no run with ${what}`);
  return [...runs].sort(compareRuns)[runs.length >> 1]!;
}

function record(map: MapData): { demos: Run[]; win: Run } {
  const played: Run[] = [];
  for (let seed = 1; seed <= ATTEMPTS; seed++) {
    const { run } = playRun(map, skill, makeRandom(seed));
    played.push(recordRun(run, { id: `demo-${map.id}-${seed}`, createdAt, source: 'demo' }));
  }
  // Winners with a small and with a large team, and one lost run.
  const winners = [3, 5].map((n) => typical(played.filter((r) => r.won && r.members === n), `${n} members`));
  const lost = typical(played.filter((r) => !r.won), 'a loss');
  const demos = [...winners, lost].sort(compareRuns).map((run, i) => {
    const nick = NAMES[map.id]![i]!;
    if (isBlockedNick(nick)) throw new Error(`${nick} is not allowed`);
    return verifyRun({ ...run, nick });
  });
  return { demos, win: demos.find((run) => run.won && run.members === 3)! };
}

const recorded = MAPS.map(record);
const demos = recorded.flatMap((r) => r.demos);
const save = (file: string, runs: Run[]): void => writeFileSync(file, `${JSON.stringify(runs.map(packRun), null, 2)}\n`);
save(DEMOS, demos);
save(WINS, recorded.map((r) => r.win));

for (const demo of demos) {
  const bytes = demo.rounds.reduce((sum, round) => sum + round.length, 0);
  const guards = getMap(demo.mapId).guards.length;
  console.log(`${demo.mapId.padEnd(12)} ${demo.nick.padEnd(16)} ${describeResult(demo, guards).padEnd(36)} ${bytes} bytes`);
}
console.log(`Wrote ${demos.length} verified demo runs to ${DEMOS} and ${recorded.length} won runs to ${WINS}`);
