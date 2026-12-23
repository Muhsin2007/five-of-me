import type Phaser from 'phaser';
import { SIM } from '../config';
import type { MapData } from '../maps/types';
import { settings } from '../settings';
import { rayWalls } from '../sim/geometry';
import { aimTicks, kindAt, visionRange } from '../sim/kinds';
import type { SimEvent, SimState } from '../sim/types';
import { GUARD_ART, MEMBER_MUZZLE, muzzleAt, type Point } from './art';
import { COLOR, DEPTH, FONT, MEMBER_RING, memberColor } from './palette';
import type { Pose, Poses } from './poses';

const MEMBER_TRACER_MS = 130;
const GUARD_TRACER_MS = 260;
const SAVED_MS = 1000;
const FLASH_MS = 70;
const PIECES = 12;
const PIECES_MS = 500;
/** A target closer than this is hit from the middle of the unit: the barrel would reach past it. */
const POINT_BLANK = 60;
const SPARK_MS = 280;
const SPARK_RAYS = 9;
const ALARM_MS = 700;
/** The light of a blocked shot. It must differ from red shots and from every member. */
const SPARK = 0x9fd8ff;

type Shot = Extract<SimEvent, { type: 'shot' }>;

interface Tracer {
  readonly shot: Shot;
  readonly life: number;
  /** Where the barrel of the unit ends, seen from its middle. */
  readonly muzzle: Point;
  age: number;
}

/** A shot that a Shield has stopped. The spark flies back where the shot came from. */
interface Spark extends Point {
  readonly angle: number;
  age: number;
}

/** The ring that spreads from a Scout. */
interface Alarm extends Point {
  age: number;
}

/** One of the pieces of a destroyed unit. */
interface Piece {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  /** How far it flies. */
  readonly reach: number;
  readonly size: number;
  readonly color: number;
  /** Members break into round pieces, guards into pointed ones. */
  readonly round: boolean;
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
  private pieces: Piece[] = [];
  private sparks: Spark[] = [];
  private alarms: Alarm[] = [];

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics().setDepth(DEPTH.effects);
    for (let i = 0; i < SIM.maxMembers; i++) {
      const style = {
        fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: '#ffffff',
        stroke: '#05070c', strokeThickness: 6,
      };
      const label = scene.add.text(0, 0, 'SAVED', style);
      this.labels.push(label.setOrigin(0.5, 1).setDepth(DEPTH.numbers).setVisible(false));
      this.savedAge.push(Infinity);
    }
  }

  destroy(): void {
    this.graphics.destroy();
    this.labels.forEach((label) => label.destroy());
  }

  clear(): void {
    this.tracers = [];
    this.pieces = [];
    this.sparks = [];
    this.alarms = [];
    this.savedAge.fill(Infinity);
    this.labels.forEach((label) => label.setVisible(false));
    this.graphics.clear();
  }

  /** Call after every simulation step: the next step replaces the events. */
  add(sim: SimState): void {
    for (const event of sim.events) {
      if (event.type === 'shot') {
        const guard = event.by === 'guard';
        const muzzle = guard ? GUARD_ART[kindAt(sim.map, event.index)].muzzle ?? MEMBER_MUZZLE : MEMBER_MUZZLE;
        this.tracers.push({ shot: event, life: guard ? GUARD_TRACER_MS : MEMBER_TRACER_MS, muzzle, age: 0 });
      } else if (event.type === 'blocked') {
        const { x, y } = sim.members[event.by]!;
        this.sparks.push({ x: event.x, y: event.y, angle: Math.atan2(y - event.y, x - event.x), age: 0 });
      } else if (event.type === 'alarm') {
        const { x, y } = sim.guards[event.guard]!;
        this.alarms.push({ x, y, age: 0 });
      } else if (event.type === 'hold') {
        this.savedAge[event.member] = 0;
      } else if (event.type === 'guardDied') {
        this.burst(sim.guards[event.guard]!, COLOR.danger, false);
      } else if (event.type === 'memberDied') {
        this.burst(sim.members[event.member]!, memberColor(event.member), true);
      }
    }
  }

  /** `alpha` is the drawing position between the last two ticks. */
  draw(deltaMs: number, sim: SimState, poses: Poses, alpha: number): void {
    this.graphics.clear();
    this.drawSaved(deltaMs, sim, poses);
    this.drawAlarms(deltaMs);
    sim.guards.forEach((guard, i) => {
      if (!guard.alive) return;
      const kind = kindAt(sim.map, i);
      const { muzzle } = GUARD_ART[kind];
      if (!muzzle) return;
      const from = poses.guards[i]!;
      if (kind === 'sniper') this.drawSight(from, muzzle, sim.map);
      const target = poses.members[guard.target];
      if (guard.mode !== 'locked' || !target) return;
      const progress = Math.min(1, (guard.timer + alpha) / aimTicks(kind));
      this.drawAimingLine(from, target, progress, muzzle);
    });
    this.drawTracers(deltaMs);
    this.drawSparks(deltaMs);
    this.drawPieces(deltaMs);
  }

  private burst({ x, y }: Point, color: number, round: boolean): void {
    for (let i = 0; i < PIECES; i++) {
      // Spread evenly, but not so evenly that it looks like a flower.
      const angle = ((i + 0.35 * (i % 3)) / PIECES) * Math.PI * 2;
      this.pieces.push({
        x, y, dirX: Math.cos(angle), dirY: Math.sin(angle),
        reach: 34 + 17 * (i % 4), size: 5 + 2 * (i % 3), color, round, age: 0,
      });
    }
  }

  /** The line of a Sniper all the way to the wall, also while it has no target. Thin, so that it is not taken for a shot. */
  private drawSight(from: Pose, muzzle: Point, map: MapData): void {
    const reach = rayWalls(from.x, from.y, from.dirX, from.dirY, map.walls, visionRange('sniper'));
    if (reach <= muzzle.x) return;
    const start = muzzleAt(muzzle, from.x, from.y, from.dirX, from.dirY);
    const x = from.x + from.dirX * reach;
    const y = from.y + from.dirY * reach;
    this.graphics.lineStyle(3, COLOR.danger, 0.75).lineBetween(start.x, start.y, x, y);
    this.graphics.fillStyle(COLOR.danger, 0.9).fillCircle(x, y, 4);
  }

  /** progress runs from 0 at lock-on to 1 at the shot. */
  private drawAimingLine(from: Pose, to: Pose, progress: number, muzzle: Point): void {
    const g = this.graphics;
    // Stop at the ring of the target, so that the robot stays visible.
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const edge = Math.min(1, MEMBER_RING / distance);
    const x = to.x + (from.x - to.x) * edge;
    const y = to.y + (from.y - to.y) * edge;
    const start = distance > muzzle.x + MEMBER_RING ? muzzleAt(muzzle, from.x, from.y, from.dirX, from.dirY) : from;
    g.lineStyle(16 + 16 * progress, COLOR.danger, 0.15 + 0.25 * progress);
    g.lineBetween(start.x, start.y, x, y);
    g.lineStyle(6 + 8 * progress, COLOR.danger, 0.65 + 0.35 * progress);
    g.lineBetween(start.x, start.y, x, y);
    if (progress > 0.5) {
      g.lineStyle(4, COLOR.white, (progress - 0.5) * 2);
      g.lineBetween(start.x, start.y, x, y);
    }
    // A ring that closes in on the target, like a fuse.
    g.lineStyle(5, COLOR.danger, 1);
    g.strokeCircle(to.x, to.y, MEMBER_RING + 6 + 34 * (1 - progress));
  }

  private drawTracers(deltaMs: number): void {
    const g = this.graphics;
    for (const tracer of this.tracers) {
      const { shot } = tracer;
      const fade = 1 - tracer.age / tracer.life;
      const guard = shot.by === 'guard';
      const color = guard ? COLOR.danger : memberColor(shot.index);
      const from = barrel(shot, tracer.muzzle);
      g.lineStyle(guard ? 16 : 9, color, 0.6 * fade).lineBetween(from.x, from.y, shot.x2, shot.y2);
      g.lineStyle(guard ? 6 : 3, COLOR.white, fade).lineBetween(from.x, from.y, shot.x2, shot.y2);
      if (tracer.age < FLASH_MS) {
        const flash = 1 - tracer.age / FLASH_MS;
        g.fillStyle(color, 0.7 * flash).fillCircle(from.x, from.y, 8 + 8 * flash);
        g.fillStyle(COLOR.white, flash).fillCircle(from.x, from.y, 3 + 5 * flash);
      }
      g.fillStyle(COLOR.white, fade).fillCircle(shot.x2, shot.y2, shot.hit ? 14 * fade + 4 : 5);
      tracer.age += deltaMs;
    }
    if (this.tracers.length > 0) this.tracers = this.tracers.filter((t) => t.age < t.life);
  }

  private drawSparks(deltaMs: number): void {
    const g = this.graphics;
    for (const spark of this.sparks) {
      const t = spark.age / SPARK_MS;
      const fade = 1 - t;
      g.fillStyle(SPARK, 0.55 * fade).fillCircle(spark.x, spark.y, 20 * fade + 4);
      g.fillStyle(COLOR.white, fade).fillCircle(spark.x, spark.y, 9 * fade + 2);
      for (let i = 0; i < SPARK_RAYS; i++) {
        // Half a circle, back towards whoever fired.
        const angle = spark.angle + (i / (SPARK_RAYS - 1) - 0.5) * Math.PI;
        const from = settings.reducedMotion ? 14 : 8 + 26 * t;
        const to = from + (10 + 6 * (i % 3)) * fade;
        const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
        g.lineStyle(4, i % 2 === 0 ? COLOR.white : SPARK, fade);
        g.lineBetween(spark.x + dx * from, spark.y + dy * from, spark.x + dx * to, spark.y + dy * to);
      }
      spark.age += deltaMs;
    }
    if (this.sparks.length > 0) this.sparks = this.sparks.filter((spark) => spark.age < SPARK_MS);
  }

  /** The ring ends where the alarm ends: guards outside it have not heard anything. */
  private drawAlarms(deltaMs: number): void {
    const g = this.graphics;
    for (const alarm of this.alarms) {
      const t = alarm.age / ALARM_MS;
      const way = settings.reducedMotion ? 1 : 1 - (1 - t) ** 2;
      g.lineStyle(10, COLOR.danger, 0.7 * (1 - t)).strokeCircle(alarm.x, alarm.y, SIM.scoutAlarmRange * way);
      g.lineStyle(3, COLOR.white, 0.7 * (1 - t)).strokeCircle(alarm.x, alarm.y, SIM.scoutAlarmRange * way);
      alarm.age += deltaMs;
    }
    if (this.alarms.length > 0) this.alarms = this.alarms.filter((alarm) => alarm.age < ALARM_MS);
  }

  private drawPieces(deltaMs: number): void {
    const g = this.graphics;
    for (const { x, y, dirX, dirY, reach, size, color, round, age } of this.pieces) {
      const t = age / PIECES_MS;
      // Fast at first. Without movement they only fade where they would have landed.
      const way = settings.reducedMotion ? 0.5 * reach : reach * (1 - (1 - t) ** 3);
      const px = x + dirX * way;
      const py = y + dirY * way;
      const s = size * (1 - 0.5 * t);
      g.fillStyle(color, 1 - t * t);
      if (round) g.fillCircle(px, py, s);
      else g.fillTriangle(px + dirX * s * 1.6, py + dirY * s * 1.6, px - dirY * s, py + dirX * s, px + dirY * s, py - dirX * s);
    }
    for (const piece of this.pieces) piece.age += deltaMs;
    if (this.pieces.length > 0) this.pieces = this.pieces.filter((piece) => piece.age < PIECES_MS);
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
      this.graphics.strokeCircle(p.x, p.y, MEMBER_RING + 4 + 40 * t);
      label.setPosition(p.x, Math.max(p.y - 44, 34)).setAlpha(Math.min(1, 2 * (1 - t)));
      this.savedAge[i] = age + deltaMs;
    });
  }
}

/** The shot itself starts in the middle of the unit. What can be seen of it starts at the barrel. */
function barrel({ x1, y1, x2, y2 }: Shot, muzzle: Point): Point {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < POINT_BLANK) return { x: x1, y: y1 };
  return muzzleAt(muzzle, x1, y1, (x2 - x1) / length, (y2 - y1) / length);
}
