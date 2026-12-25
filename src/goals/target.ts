import { neighbours } from '../board/ranking';
import { seconds } from '../board/text';
import type { Run } from '../board/types';
import { capitalised, whose } from './names';

/**
 * What is missing to the next place above a run, or by how much it leads. The order is the one of the
 * leaderboard. `others` are the runs it is compared with, and may contain the run itself.
 */
export function nearestTarget(run: Run, others: readonly Run[], ownId?: string): string | null {
  const { above, below } = neighbours(run, others);
  const next = above.at(-1);
  if (next) return missing(run, next, whose(next, ownId));
  const second = below[0];
  return second ? lead(run, second, whose(second, ownId)) : null;
}

function missing(run: Run, above: Run, name: string): string {
  if (above.won && !run.won) return `${capitalised(name)} won with ${above.members}`;
  if (!run.won) {
    const kills = above.kills - run.kills;
    if (kills > 0) return `${guards(kills)} behind ${name}`;
    const capture = above.captureTicks - run.captureTicks;
    return capture > 0 ? `${seconds(capture)} of capture behind ${name}` : `Level with ${name}`;
  }
  if (above.members < run.members) return `${capitalised(name)} did it with ${above.members}`;
  const behind = run.timeTicks - above.timeTicks;
  return behind > 0 ? `${seconds(behind)} behind ${name}` : `Level with ${name}`;
}

function lead(run: Run, below: Run, name: string): string {
  if (run.won && !below.won) return 'The only win so far';
  if (!run.won) {
    const kills = run.kills - below.kills;
    if (kills > 0) return `${guards(kills)} ahead of ${name}`;
    const capture = run.captureTicks - below.captureTicks;
    return capture > 0 ? `${seconds(capture)} of capture ahead of ${name}` : `Level with ${name}`;
  }
  if (below.members > run.members) return `${capitalised(name)} needed ${below.members}`;
  const ahead = below.timeTicks - run.timeTicks;
  return ahead > 0 ? `${seconds(ahead)} ahead of ${name}` : `Level with ${name}`;
}

function guards(count: number): string {
  return `${count} ${count === 1 ? 'guard' : 'guards'}`;
}
