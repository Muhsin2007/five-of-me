import type { Result } from '../board/types';
import { GOALS } from '../config';

export const MOST_STARS = 3;

type Won = Pick<Result, 'won' | 'members'>;

/** 0 to 3. They follow from the best result, so nothing else has to be stored. */
export function starsOf(best: Won | undefined): number {
  if (!best?.won) return 0;
  if (best.members <= GOALS.threeStarMembers) return 3;
  return best.members <= GOALS.twoStarMembers ? 2 : 1;
}

/** What the next star needs, or null when there is none left. */
export function nextStar(best: Won | undefined): string | null {
  switch (starsOf(best)) {
    case 0: return 'First star: win';
    case 1: return `Next star: win with ${GOALS.twoStarMembers} of me`;
    case 2: return `Next star: win with ${GOALS.threeStarMembers} of me`;
    default: return null;
  }
}
