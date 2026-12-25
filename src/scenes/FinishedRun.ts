import type { Board } from '../board/Board';
import { DEFAULT_NICK } from '../board/nick';
import { recordRun, verifyRun } from '../board/record';
import type { Run } from '../board/types';
import { isTuned } from '../config';
import { titlesOf, type TitleId } from '../goals/titles';
import type { RunState } from '../sim/run';

/** What else is known about a run when it ends. */
export interface Occasion {
  /** The date, if it was started as the level of the day. */
  readonly day?: string | null;
  /** The run of a friend that it was played against. */
  readonly friend?: Run | null;
}

/** A run that is over, on its way through the last screens. Verified once and saved at most once. */
export class FinishedRun {
  /** Null if the run may not be saved. */
  readonly record: Run | null;
  readonly practice: boolean;
  readonly mapId: string;
  /** How the last round ended, if it was lost. */
  readonly reason: string;
  readonly friend: Run | null;
  /** The titles that the win has earned, new or not. */
  readonly titles: readonly TitleId[];
  /** The one to show, if the player did not have it on this level. */
  newTitle: TitleId | null = null;
  private saved: Run | null = null;

  constructor(run: RunState, private readonly board: Board, createdAt = Date.now(), { day = null, friend = null }: Occasion = {}) {
    this.practice = run.practice;
    this.mapId = run.map.id;
    this.reason = run.sim.members.some((member) => member.alive) ? 'Time ran out' : 'Nobody left';
    let record: Run | null = null;
    try {
      record = verifyRun(recordRun(run, { createdAt, source: 'player', day }));
    } catch (error) {
      console.warn('The run did not pass verification.', error);
    }
    this.record = record;
    this.friend = friend;
    this.titles = record ? titlesOf(record) : [];
  }

  /** The name it was saved with, or null. */
  get nick(): string | null {
    return this.saved?.nick ?? null;
  }

  /** Puts the run on the board. Returns null while that is impossible. */
  save(nick = DEFAULT_NICK): Run | null {
    if (this.saved) return this.saved;
    // The board verifies the run once more before it keeps it.
    if (this.record && !isTuned()) this.saved = this.board.add({ ...this.record, nick }).run;
    return this.saved;
  }
}
