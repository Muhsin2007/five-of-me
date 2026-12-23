import type Phaser from 'phaser';
import { decodeRun, verifyRun } from '../board/record';
import type { Run } from '../board/types';
import { getMap } from '../maps';
import { openLastRound, stepRecorded } from '../replay/resimulate';
import { FixedClock } from '../scenes/clock';
import { liveIndex, type RunState } from '../sim/run';
import type { Input } from '../sim/types';
import { Effects } from './Effects';
import { Poses } from './poses';
import { Trails } from './Trails';
import { createWorld, type World } from './World';

/** Shows the last round of a stored run at normal speed. The menu and the replays share it. */
export class Playback {
  run: RunState;
  private readonly rounds: Input[][];
  private clock = new FixedClock();
  private poses: Poses;
  private readonly world: World;
  private readonly effects: Effects;
  private readonly trails: Trails | null;

  /** Throws, and draws nothing, if the recording is damaged. Storage may have changed since the run was saved. */
  constructor(scene: Phaser.Scene, readonly record: Run, options: { readonly trails?: boolean } = {}) {
    verifyRun(record);
    this.rounds = decodeRun(record);
    this.run = openLastRound(getMap(record.mapId), this.rounds);
    this.poses = new Poses(this.run.sim);
    this.world = createWorld(scene, this.run.map);
    this.effects = new Effects(scene);
    this.trails = options.trails ? new Trails(scene) : null;
  }

  /** From the start of the round again. */
  restart(): void {
    this.run = openLastRound(this.run.map, this.rounds);
    this.clock = new FixedClock();
    this.poses = new Poses(this.run.sim);
    this.effects.clear();
    this.trails?.clear();
  }

  /** Simulates and draws one frame. `afterTick` is called after every simulation step. */
  update(delta: number, afterTick?: (run: RunState) => void): void {
    const { run, poses } = this;
    const ticks = run.finished ? 0 : this.clock.advance(delta);
    for (let i = 0; i < ticks && !run.finished; i++) {
      poses.remember(run.sim);
      stepRecorded(run, this.rounds.at(-1)!);
      this.world.add(run.sim.events);
      this.effects.add(run.sim);
      this.trails?.add(run.sim);
      afterTick?.(run);
    }
    const alpha = run.finished ? 1 : this.clock.alpha;
    poses.blend(run.sim, alpha);
    this.world.draw({ sim: run.sim, poses, live: liveIndex(run), aim: null, delta });
    this.trails?.draw(run.sim);
    this.effects.draw(delta, run.sim, poses, alpha);
  }

  destroy(): void {
    this.world.destroy();
    this.effects.destroy();
    this.trails?.destroy();
  }
}
