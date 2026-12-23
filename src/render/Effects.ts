import type Phaser from 'phaser';
import { SIM } from '../config';
import type { SimEvent, SimState } from '../sim/types';
import { COLOR, DEPTH, FONT, memberColor } from './palette';
import type { Pose, Poses } from './poses';

const MEMBER_TRACER_MS = 130;
const GUARD_TRACER_MS = 260;
const SAVED_MS = 1000;

type Shot = Extract<SimEvent, { type: 'shot' }>;

interface Tracer {
  readonly shot: Shot;
  readonly life: number;
  age: number;
}

/** Draws the aiming lines of the guards and everything that lasts only a moment. */
export class Effects {
  private readonly graphics: Phaser.GameObjects.Graphics;
  /** One "SAVED" label per member. */
  private readonly labels: Phaser.GameObjects.Text[] = [];
  /** Ms since each member was saved; Infinity when there is nothing to show. */
  private readonly savedAge: number[] = [];
  private tracers: Tracer[] = [];

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics().setDepth(DEPTH.effects);
    for (let i = 0; i < SIM.maxMembers; i++) {
      const style = {
        fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: '#ffffff',
        stroke: '#05070c', strokeThickness: 6,
      };
      const label = scene.add.text(0, 0, 'SAVED', style);
      this.labels.push(label.setOrigin(0.5, 1).setDepth(DEPTH.effects).setVisible(false));
      this.savedAge.push(Infinity);
    }
  }

  destroy(): void {
    this.graphics.destroy();
    this.labels.forEach((label) => label.destroy());
  }

  clear(): void {
    this.tracers = [];
    this.savedAge.fill(Infinity);
    this.labels.forEach((label) => label.setVisible(false));
    this.graphics.clear();
  }

  /** Call after every simulation step: the next step replaces the events. */
  add(events: readonly SimEvent[]): void {
    for (const event of events) {
      if (event.type === 'shot') {
        const life = event.by === 'guard' ? GUARD_TRACER_MS : MEMBER_TRACER_MS;
        this.tracers.push({ shot: event, life, age: 0 });
      } else if (event.type === 'hold') {
        this.savedAge[event.member] = 0;
      }
    }
  }

  /** `alpha` is the drawing position between the last two ticks. */
  draw(deltaMs: number, sim: SimState, poses: Poses, alpha: number): void {
    this.graphics.clear();
    this.drawSaved(deltaMs, sim, poses);
    sim.guards.forEach((guard, i) => {
      const target = poses.members[guard.target];
      if (!guard.alive || guard.mode !== 'locked' || !target) return;
      const progress = Math.min(1, (guard.timer + alpha) / SIM.guardAimTicks);
      this.drawAimingLine(poses.guards[i]!, target, progress);
    });
    this.drawTracers(deltaMs);
  }

  /** progress runs from 0 at lock-on to 1 at the shot. */
  private drawAimingLine(from: Pose, to: Pose, progress: number): void {
    const g = this.graphics;
    // Stop at the edge of the target, so its number stays readable.
    const edge = Math.min(1, SIM.memberRadius / Math.hypot(to.x - from.x, to.y - from.y));
    const x = to.x + (from.x - to.x) * edge;
    const y = to.y + (from.y - to.y) * edge;
    g.lineStyle(16 + 16 * progress, COLOR.danger, 0.15 + 0.25 * progress);
    g.lineBetween(from.x, from.y, x, y);
    g.lineStyle(6 + 8 * progress, COLOR.danger, 0.65 + 0.35 * progress);
    g.lineBetween(from.x, from.y, x, y);
    if (progress > 0.5) {
      g.lineStyle(4, COLOR.white, (progress - 0.5) * 2);
      g.lineBetween(from.x, from.y, x, y);
    }
    // A ring that closes in on the target, like a fuse.
    g.lineStyle(5, COLOR.danger, 1);
    g.strokeCircle(to.x, to.y, SIM.memberRadius + 8 + 34 * (1 - progress));
  }

  private drawTracers(deltaMs: number): void {
    const g = this.graphics;
    for (const tracer of this.tracers) {
      const { shot } = tracer;
      const fade = 1 - tracer.age / tracer.life;
      const guard = shot.by === 'guard';
      const color = guard ? COLOR.danger : memberColor(shot.index);
      g.lineStyle(guard ? 16 : 9, color, 0.6 * fade).lineBetween(shot.x1, shot.y1, shot.x2, shot.y2);
      g.lineStyle(guard ? 6 : 3, COLOR.white, fade).lineBetween(shot.x1, shot.y1, shot.x2, shot.y2);
      g.fillStyle(COLOR.white, fade).fillCircle(shot.x2, shot.y2, shot.hit ? 14 * fade + 4 : 5);
      tracer.age += deltaMs;
    }
    if (this.tracers.length > 0) this.tracers = this.tracers.filter((t) => t.age < t.life);
  }

  private drawSaved(deltaMs: number, sim: SimState, poses: Poses): void {
    this.labels.forEach((label, i) => {
      const age = this.savedAge[i]!;
      const p = poses.members[i];
      const visible = p !== undefined && age < SAVED_MS && sim.members[i]!.alive;
      label.setVisible(visible);
      if (!visible) return;
      const t = age / SAVED_MS;
      this.graphics.lineStyle(5, memberColor(i), 1 - t);
      this.graphics.strokeCircle(p.x, p.y, SIM.memberRadius + 10 + 44 * t);
      label.setPosition(p.x, Math.max(p.y - 34, 34)).setAlpha(Math.min(1, 2 * (1 - t)));
      this.savedAge[i] = age + deltaMs;
    });
  }
}
