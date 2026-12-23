import { SIM } from '../config';
import { MAPS } from '../maps';
import { loadDemoRuns } from './demos';
import { isBlockedNick, isValidNick } from './nick';
import { isRun, verifyRun } from './record';
import { openStorage, type RunStorage } from './storage';
import type { Run } from './types';

/** After this long the player is told that runs are not safe yet. */
const SLOW_MS = 3000;

/**
 * All runs of this device for the current simulation version. The list in
 * memory is what the game shows; storage is a copy that survives a reload. The
 * game never waits for storage and keeps working when storage fails. If storage
 * answers late, it still gets every run played so far.
 */
export class Board {
  /** False while storage does not work: new runs would be lost when the page closes. */
  persistent = true;
  /** Grows when stored runs arrive, so that an open leaderboard can show them. */
  revision = 0;
  /** Settles when the stored runs have been read, or storage has failed. Never rejects. */
  readonly ready: Promise<void>;

  private list: Run[] = [];
  private storage: RunStorage | null = null;
  /** Ids that were deleted here. Stored runs may still be on their way from storage. */
  private readonly removed = new Set<string>();
  /** Changes are written one after another, so that they share one retry. */
  private writing: Promise<void>;

  constructor(
    private readonly open: () => Promise<RunStorage> = openStorage,
    private readonly demos: readonly Run[] = loadDemoRuns(),
  ) {
    this.ready = this.load();
    this.writing = this.ready;
  }

  /** Runs of one map, demo runs included, in no particular order. */
  runs(mapId: string): Run[] {
    return [...this.list, ...this.demos].filter((run) => run.mapId === mapId);
  }

  /**
   * Verifies a run and puts it on the board. Throws, and keeps nothing, if the
   * run does not pass. `stored` settles when the copy in storage is written.
   */
  add(candidate: Run): { run: Run; stored: Promise<void> } {
    const run = verifyRun(candidate);
    if (!isValidNick(run.nick) || isBlockedNick(run.nick)) throw new Error('This nick is not allowed');
    if (this.list.some((other) => other.id === run.id)) throw new Error('This run is already on the board');
    this.list.push(run);
    return { run, stored: this.queue((storage) => storage.save(run)) };
  }

  /** All runs of players on this device, for the staff. */
  get played(): Run[] {
    return [...this.list];
  }

  /** Deletes runs of players for good. Demo runs cannot be deleted. Settles when storage has done it too. */
  remove(ids: readonly string[]): Promise<void> {
    for (const id of ids) this.removed.add(id);
    this.list = this.list.filter((run) => !this.removed.has(run.id));
    this.revision++;
    return this.queue((storage) => storage.remove(ids));
  }

  private async load(): Promise<void> {
    const slow = this.warnWhenSlow();
    try {
      const storage = await this.open();
      const boards = await Promise.all(MAPS.map((map) => storage.load(map.id, SIM.version)));
      const known = new Set(this.list.map((run) => run.id));
      this.list.push(...boards.flat().filter(isRun).filter((run) => !known.has(run.id) && !this.removed.has(run.id)));
      this.storage = storage;
      this.persistent = true;
      this.revision++;
    } catch (error) {
      this.giveUpStorage(error);
    } finally {
      clearTimeout(slow);
    }
  }

  private queue(change: (storage: RunStorage) => Promise<void>): Promise<void> {
    this.writing = this.writing.then(() => this.write(change));
    return this.writing;
  }

  private async write(change: (storage: RunStorage) => Promise<void>): Promise<void> {
    if (!this.storage) return;
    const slow = this.warnWhenSlow();
    try {
      await change(this.storage).catch(async () => {
        // The browser may have closed the connection. Try once more with a new one.
        this.storage = await this.open();
        await change(this.storage);
      });
      this.persistent = true;
    } catch (error) {
      this.giveUpStorage(error);
    } finally {
      clearTimeout(slow);
    }
  }

  private warnWhenSlow(): ReturnType<typeof setTimeout> {
    return setTimeout(() => this.warn(new Error('Storage has not answered yet')), SLOW_MS);
  }

  private giveUpStorage(reason: unknown): void {
    this.storage = null;
    this.warn(reason);
  }

  private warn(reason: unknown): void {
    this.persistent = false;
    console.warn('Storage is unavailable, runs are kept in memory only.', reason);
  }
}
