import type Phaser from 'phaser';
import { SIM } from '../config';
import type { GuardKind, MapData, Site } from '../maps/types';
import { settings } from '../settings';
import { rayWalls } from '../sim/geometry';
import { coneCos, kindAt, kindOf, visionRange } from '../sim/kinds';
import { isHeld } from '../sim/sim';
import type { SimEvent, SimState } from '../sim/types';
import { GUARD_ART, UNIT_SCALE, memberKey, shadowOf } from './art';
import { createBackdrop } from './backdrop';
import { Motion, pulse } from './motion';
import { COLOR, DEPTH, FONT, MEMBER_RING, memberColor } from './palette';
import type { Pose, Poses } from './poses';
import type { Aim, World, WorldFrame } from './World';

const CONE_RAYS = 40;
const RING_START = -Math.PI / 2;
/** Always to the same side, however the unit turns. */
const SHADOW = { x: 7, y: -11, alpha: 0.5 } as const;
/** The disc with the number, beside the ring. */
const BADGE = { x: -24, y: -26, r: 13 } as const;
const HOLD_PULSE_MS = 1600;
/** The line starts in front of the blaster. */
const AIM_START = 52;

/** The picture of a unit from above, with its shadow. */
interface Figure {
  readonly body: Phaser.GameObjects.Image;
  readonly shadow: Phaser.GameObjects.Image;
  motion: Motion;
}

/** Draws the map, the site and the units with the pictures of art/. Scenes use it through World.ts only. */
export class WorldView implements World {
  private readonly backdrop: Phaser.GameObjects.Image[];
  /** Below the units: cones, the fallen, the champion's team. */
  private readonly ground: Phaser.GameObjects.Graphics;
  /** Above the units: aim, progress of the capture, rings and badges. */
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly members: Figure[];
  private readonly guards: Figure[];
  private readonly numbers: Phaser.GameObjects.Text[] = [];
  private time = 0;
  /** The round that is being drawn. Every round has its own. */
  private poses: Poses | null = null;
  /** Where the units were in the last frame. */
  private last: { members: Pose[]; guards: Pose[] } = { members: [], guards: [] };

  constructor(scene: Phaser.Scene, private readonly map: MapData) {
    this.backdrop = createBackdrop(scene, map);
    this.ground = scene.add.graphics().setDepth(DEPTH.ground);
    this.marks = scene.add.graphics().setDepth(DEPTH.marks);
    const figure = (key: string): Figure => ({
      shadow: scene.add.image(0, 0, shadowOf(key)).setDepth(DEPTH.shadows).setVisible(false),
      body: scene.add.image(0, 0, key).setDepth(DEPTH.units).setVisible(false),
      motion: new Motion(),
    });
    this.guards = map.guards.map((spec) => figure(GUARD_ART[kindOf(spec)].key));
    // The live player is the last member, so it ends up on top of its clones.
    this.members = Array.from({ length: SIM.maxMembers }, (_, i) => figure(memberKey(i)));
    for (let i = 0; i < SIM.maxMembers; i++) {
      const style = { fontFamily: FONT, fontSize: '19px', fontStyle: 'bold', color: '#0b0d12' };
      const text = scene.add.text(0, 0, String(i + 1), style);
      this.numbers.push(text.setOrigin(0.5).setDepth(DEPTH.numbers).setVisible(false));
    }
  }

  destroy(): void {
    const figures = [...this.members, ...this.guards].flatMap(({ body, shadow }) => [body, shadow]);
    for (const part of [...this.backdrop, this.ground, this.marks, ...figures, ...this.numbers]) part.destroy();
  }

  add(events: readonly SimEvent[]): void {
    for (const event of events) {
      if (event.type === 'shot') (event.by === 'guard' ? this.guards : this.members)[event.index]?.motion.shoot();
      else if (event.type === 'alarm') this.guards[event.guard]?.motion.spin();
    }
  }

  draw({ sim, poses, live, aim, ghost, delta }: WorldFrame): void {
    if (poses !== this.poses) this.beginRound(poses);
    this.time += delta;
    this.ground.clear();
    this.marks.clear();

    this.drawSites(sim);
    sim.guards.forEach((g, i) => {
      if (g.alive) this.drawCone(poses.guards[i]!, kindAt(this.map, i), g.mode === 'locked');
      else this.drawWreck(poses.guards[i]!);
    });
    ghost?.sim.members.forEach((m, i) => {
      if (m.alive) this.drawOutline(ghost.poses.members[i]!);
    });
    sim.members.forEach((m, i) => {
      if (!m.alive) this.drawFallen(poses.members[i]!, memberColor(i));
    });
    if (aim) this.drawAim(poses.members[live]!, aim);

    this.guards.forEach((figure, i) => this.place(figure, poses.guards[i], this.last.guards[i], sim.guards[i]?.alive, delta));
    this.members.forEach((figure, i) => this.place(figure, poses.members[i], this.last.members[i], sim.members[i]?.alive, delta));
    this.last = { members: poses.members.map((p) => ({ ...p })), guards: poses.guards.map((p) => ({ ...p })) };

    this.drawCapture(sim);
    sim.members.forEach((m, i) => {
      if (m.alive) this.drawRing(poses.members[i]!, memberColor(i), i === live, m.holding);
    });
    this.placeBadges(sim, poses);
  }

  private beginRound(poses: Poses): void {
    this.poses = poses;
    this.last = { members: [], guards: [] };
    this.members.forEach((figure) => { figure.motion = new Motion(); });
    this.guards.forEach((figure, i) => { figure.motion = new Motion(GUARD_ART[kindAt(this.map, i)].hovers, i * 0.37); });
  }

  private place({ body, shadow, motion }: Figure, p: Pose | undefined, before: Pose | undefined, alive: boolean | undefined, delta: number): void {
    const visible = p !== undefined && alive === true;
    body.setVisible(visible);
    shadow.setVisible(visible);
    if (!visible) return;
    motion.advance(delta, before ? Math.hypot(p.x - before.x, p.y - before.y) : 0);
    const { scale, turn, back, height } = motion.posture(settings.reducedMotion);
    const angle = Math.atan2(p.dirY, p.dirX) + turn;
    const x = p.x - p.dirX * back;
    const y = p.y - p.dirY * back;
    body.setPosition(x, y).setRotation(angle).setScale(UNIT_SCALE * scale);
    // The higher a unit hovers, the farther away and the fainter its shadow is.
    shadow.setPosition(x + SHADOW.x * (1 + 0.5 * height), y + SHADOW.y * (1 + 0.5 * height)).setRotation(angle)
      .setDisplaySize(body.displayWidth, body.displayHeight).setAlpha(SHADOW.alpha * (1 - 0.35 * height));
  }

  /** The seen area: a fan of rays, each cut off by the first wall it meets. */
  private drawCone(p: Pose, kind: GuardKind, locked: boolean): void {
    const g = this.ground;
    const halfAngle = Math.acos(coneCos(kind));
    const range = visionRange(kind);
    const from = Math.atan2(p.dirY, p.dirX) - halfAngle;
    g.fillRadialGradient(p.x, p.y, 0, range, [
      { color: COLOR.danger, alpha: locked ? 0.62 : 0.42 },
      { color: COLOR.danger, alpha: locked ? 0.32 : 0.17 },
    ]);
    g.beginPath();
    g.moveTo(p.x, p.y);
    for (let i = 0; i < CONE_RAYS; i++) {
      const angle = from + (2 * halfAngle * i) / (CONE_RAYS - 1);
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const reach = rayWalls(p.x, p.y, dx, dy, this.map.walls, range);
      g.lineTo(p.x + dx * reach, p.y + dy * reach);
    }
    g.closePath();
    g.fillPath();
  }

  /** A circle lights up while somebody stands in it, so that with two of them one can see which is missing. */
  private drawSites(sim: SimState): void {
    for (const site of this.map.sites) {
      if (isHeld(sim, site)) this.ground.fillStyle(COLOR.white, 0.14).fillCircle(site.x, site.y, site.r);
    }
  }

  /** Above the units, because it decides the round. Two circles share one progress, and both show it. */
  private drawCapture(sim: SimState): void {
    for (const site of this.map.sites) this.drawProgress(sim, site);
  }

  private drawProgress(sim: SimState, { x, y, r }: Site): void {
    const g = this.marks;
    const progress = Math.min(1, sim.capture / SIM.captureTicks);
    g.lineStyle(4, COLOR.white, 0.4).strokeCircle(x, y, r);
    if (progress <= 0) return;
    g.lineStyle(14, COLOR.white, sim.capturing ? 1 : 0.7);
    if (progress >= 1) {
      g.strokeCircle(x, y, r);
      return;
    }
    g.beginPath();
    g.arc(x, y, r, RING_START, RING_START + progress * Math.PI * 2);
    g.strokePath();
  }

  /** A faint line that shows how far a shot towards the cursor would reach. */
  private drawAim(p: Pose, aim: Aim): void {
    const dx = aim.x - p.x;
    const dy = aim.y - p.y;
    const n = Math.hypot(dx, dy);
    if (n < SIM.memberStopDistance) return;
    const ux = dx / n;
    const uy = dy / n;
    const reach = rayWalls(p.x, p.y, ux, uy, this.map.walls, SIM.memberShotRange);
    const alpha = aim.fire ? 0.65 : 0.35;
    const g = this.marks;
    if (reach > AIM_START) {
      g.lineStyle(3, COLOR.white, alpha).lineBetween(p.x + ux * AIM_START, p.y + uy * AIM_START, p.x + ux * reach, p.y + uy * reach);
    }
    g.fillStyle(COLOR.white, alpha + 0.15).fillCircle(p.x + ux * reach, p.y + uy * reach, 5);
  }

  /**
   * A member of the champion's team. No robot, no colour, no number and a
   * broken line, so nobody takes it for a teammate.
   */
  private drawOutline(p: Pose): void {
    const g = this.ground;
    const r = SIM.memberRadius + 4;
    const parts = 6;
    g.lineStyle(3, COLOR.white, 0.5);
    for (let i = 0; i < parts; i++) {
      const from = (i / parts) * Math.PI * 2;
      g.beginPath();
      g.arc(p.x, p.y, r, from, from + (0.6 / parts) * Math.PI * 2);
      g.strokePath();
    }
    g.lineBetween(p.x, p.y, p.x + p.dirX * r, p.y + p.dirY * r);
  }

  private drawFallen(p: Pose, color: number): void {
    const s = 12;
    this.ground
      .lineStyle(6, color, 0.45)
      .lineBetween(p.x - s, p.y - s, p.x + s, p.y + s)
      .lineBetween(p.x - s, p.y + s, p.x + s, p.y - s);
  }

  /** Where a guard stood. */
  private drawWreck({ x, y }: Pose): void {
    const s = SIM.guardRadius;
    const corners = [{ x, y: y - s }, { x: x + s, y }, { x, y: y + s }, { x: x - s, y }];
    this.ground.lineStyle(3, COLOR.danger, 0.35).strokePoints(corners as Phaser.Math.Vector2[], true);
  }

  private drawRing(p: Pose, color: number, live: boolean, holding: boolean): void {
    const g = this.marks;
    if (live) g.lineStyle(5, COLOR.white, 1).strokeCircle(p.x, p.y, MEMBER_RING);
    else g.lineStyle(3, color, 1).strokeCircle(p.x, p.y, MEMBER_RING);
    if (!holding) return;
    const swing = settings.reducedMotion ? 0.5 : pulse(this.time, HOLD_PULSE_MS);
    g.lineStyle(2, color, 0.9 - 0.5 * swing).strokeCircle(p.x, p.y, MEMBER_RING + 6 + 6 * swing);
  }

  private placeBadges(sim: SimState, poses: Poses): void {
    this.numbers.forEach((text, i) => {
      const p = poses.members[i];
      const visible = p !== undefined && sim.members[i]!.alive && !this.isCovered(sim, poses, i);
      text.setVisible(visible);
      if (!visible) return;
      const x = Math.max(p.x + BADGE.x, BADGE.r);
      const y = Math.max(p.y + BADGE.y, BADGE.r);
      this.marks.fillStyle(memberColor(i), 1).fillCircle(x, y, BADGE.r);
      text.setPosition(x, y);
    });
  }

  /** At the spawn all members share one spot: only the top number may show. */
  private isCovered(sim: SimState, poses: Poses, index: number): boolean {
    const p = poses.members[index]!;
    for (let i = index + 1; i < sim.members.length; i++) {
      const q = poses.members[i]!;
      if (sim.members[i]!.alive && Math.hypot(q.x - p.x, q.y - p.y) < SIM.memberRadius) return true;
    }
    return false;
  }
}

/** In map units. Shapes are larger than in the game, so that they can still be recognised. */
export function drawMapPreview(g: Phaser.GameObjects.Graphics, map: MapData): void {
  g.fillStyle(COLOR.floor, 1).fillRect(0, 0, map.width, map.height);
  for (const { x, y, r } of map.sites) {
    g.fillStyle(COLOR.white, 0.25).fillCircle(x, y, r);
    g.lineStyle(12, COLOR.white, 0.9).strokeCircle(x, y, r);
  }
  g.fillStyle(COLOR.wall, 1);
  for (const w of map.walls) g.fillRect(w.x, w.y, w.w, w.h);
  g.fillStyle(COLOR.danger, 1);
  for (const { x, y } of map.guards) {
    const s = 38;
    g.fillTriangle(x - s, y, x + s, y, x, y - s).fillTriangle(x - s, y, x + s, y, x, y + s);
  }
  g.fillStyle(memberColor(0), 1).fillCircle(map.spawn.x, map.spawn.y, 34);
}
