import type { Run } from '../board/types';
import type { TitleId } from '../goals/titles';
import type { GuardKind } from '../maps/types';
import {
  NO_PROGRESS, loadProgress, saveProgress, withMet, withResult, withTitles, withWin, type Progress, type ProgressStorage,
} from './progress';

/** The progress of whoever plays on this device. Every change is kept at once. */
class DeviceProgress {
  current: Progress;

  constructor(private readonly storage: ProgressStorage | null) {
    this.current = loadProgress(storage);
  }

  /** `challenge`: a win opens the next level. */
  finished(run: Run, titles: readonly TitleId[], challenge: boolean): void {
    const { mapId, id } = run;
    const progress = withTitles(withResult(this.current, mapId, run, id), mapId, titles);
    this.change(challenge && run.won ? withWin(progress, mapId) : progress);
  }

  introduced(kind: GuardKind): void {
    this.change(withMet(this.current, kind));
  }

  /** For the next visitor of a booth. */
  reset(): void {
    this.change(NO_PROGRESS);
  }

  private change(progress: Progress): void {
    if (progress === this.current) return;
    this.current = progress;
    // Without storage it lasts until the page closes.
    saveProgress(this.storage, progress);
  }
}

export const progress = new DeviceProgress(deviceStorage());

/** Even looking at localStorage can throw, for example when cookies are blocked. */
function deviceStorage(): ProgressStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
