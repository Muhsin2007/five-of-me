import { decodeRun, verifyRun } from '../board/record';
import type { Run } from '../board/types';
import { isTuned } from '../config';
import { getMap } from '../maps';
import type { RunState } from '../sim/run';
import type { Input } from '../sim/types';
import { openLastRound, stepRecorded } from './resimulate';

/**
 * The winning round of a stored run, simulated beside the player's round in a
 * world of its own. It only shares the map, which nobody changes, so it cannot
 * influence the player's run.
 */
export class Ghost {
  /** The world of the champion. Replaced for every round of the player. */
  run: RunState;
  private readonly rounds: Input[][];

  /** Throws if the recording does not pass verification. */
  constructor(readonly record: Run) {
    verifyRun(record);
    this.rounds = decodeRun(record);
    this.run = this.open();
  }

  /** Back to the start of the winning round. */
  restart(): void {
    // The recording only fits the shipped numbers. step() stops for the same reason.
    if (!isTuned()) this.run = this.open();
  }

  /** One tick. After its win the champion stands still. */
  step(): void {
    if (!this.run.finished && !isTuned()) stepRecorded(this.run, this.rounds.at(-1)!);
  }

  private open(): RunState {
    return openLastRound(getMap(this.record.mapId), this.rounds);
  }
}
