import type { Run } from '../board/types';
import type { RunState } from '../sim/run';

/** What the scenes hand to each other. Play stays below; the others open on top of it. */

export interface ResultsData {
  readonly run: RunState;
}

export type Tab = 'today' | 'all';

export interface BoardData {
  readonly mapId: string;
  /** The run that was just saved, or null when the board was opened from the start screen. */
  readonly ownId: string | null;
  /** Leave it out to let the board choose. */
  readonly tab?: Tab | undefined;
}

export interface ReplayData {
  readonly run: Run;
  /** The board to return to. */
  readonly back: BoardData;
}
