import type Phaser from 'phaser';
import type { Board } from '../board/Board';
import { runsToShow } from '../board/ranking';
import { FLOW, isTuned } from '../config';
import { Playback } from './Playback';

/** Break between two showings of the same run. */
const REPEAT_MS = 1500;

/** Plays the best run of the day on a level again and again, or a demo run if nobody has played it today. */
export class Showreel {
  playback: Playback | null = null;
  private shown = 0;
  private lastTime: number | null = null;
  private endedMs = 0;

  /** `onChange` is called whenever another run is shown. */
  constructor(
    private readonly scene: Phaser.Scene, private readonly board: Board,
    private readonly mapId: string, private readonly onChange: (playback: Playback | null) => void,
  ) {
    this.choose();
  }

  update(time: number): void {
    const delta = this.lastTime === null ? 0 : Math.min(Math.max(time - this.lastTime, 0), FLOW.maxFrameMs);
    this.lastTime = time;
    // Stored runs arrive a moment after the page has loaded.
    if (this.shown !== this.board.revision) this.choose();
    const { playback } = this;
    if (!playback || isTuned()) return;
    playback.update(delta);
    if (!playback.run.finished) return;
    this.endedMs += delta;
    if (this.endedMs < REPEAT_MS) return;
    this.endedMs = 0;
    playback.restart();
  }

  private choose(): void {
    this.shown = this.board.revision;
    const runs = runsToShow(this.board.runs(this.mapId), Date.now());
    if (this.playback && this.playback.record.id === runs[0]?.id) return;
    this.playback?.destroy();
    this.playback = null;
    this.endedMs = 0;
    for (const run of runs) {
      try {
        this.playback = new Playback(this.scene, run);
        break;
      } catch (error) {
        console.warn('A stored run cannot be played.', error);
      }
    }
    this.onChange(this.playback);
  }
}
