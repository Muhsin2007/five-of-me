import type Phaser from 'phaser';
import { SIM } from '../config';
import type { MapData } from '../maps/types';
import { rayWalls } from '../sim/geometry';
import type { SimState } from '../sim/types';
import { COLOR, DEPTH, FONT, memberColor } from './palette';
import type { Pose, Poses } from './poses';
import type { Aim, World, WorldFrame } from './World';

const CONE_RAYS = 40;
const RING_START = -Math.PI / 2;
/** Read every time: the tuning panel can change the numbers. */
const guardSize = (): number => SIM.guardRadius + 6;
const GRID_STEP = 100;

/** Draws the map, the site and the units with plain shapes. Scenes use it through World.ts only. */
export class WorldView implements World {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly walls: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly units: Phaser.GameObjects.Graphics;
  private readonly numbers: Phaser.GameObjects.Text[] = [];

  constructor(scene: Phaser.Scene, private readonly map: MapData) {
    this.floor = scene.add.graphics().setDepth(DEPTH.floor);
    drawFloor(this.floor, map);
    // Above the cones, which may bleed slightly over a corner between two rays.
    this.walls = scene.add.graphics().setDepth(DEPTH.walls);
    drawWalls(this.walls, map);
    this.ground = scene.add.graphics().setDepth(DEPTH.ground);
    this.units = scene.add.graphics().setDepth(DEPTH.units);
    for (let i = 0; i < SIM.maxMembers; i++) {
      const style = { fontFamily: FONT, fontSize: '23px', fontStyle: 'bold', color: '#0b0d12' };
      const text = scene.add.text(0, 0, String(i + 1), style);
      this.numbers.push(text.setOrigin(0.5).setDepth(DEPTH.numbers).setVisible(false));
    }
  }

  destroy(): void {
    for (const part of [this.floor, this.walls, this.ground, this.units, ...this.numbers]) part.destroy();
  }

  draw({ sim, poses, live, aim, ghost }: WorldFrame): void {
    this.ground.clear();
    this.units.clear();
    sim.guards.forEach((g, i) => {
      if (g.alive) this.drawCone(poses.guards[i]!, g.mode === 'locked');
    });
    this.drawSite(sim);
    ghost?.sim.members.forEach((m, i) => {
      if (m.alive) this.drawOutline(ghost.poses.members[i]!);
    });
    if (aim) this.drawAim(poses.members[live]!, aim);
    sim.members.forEach((m, i) => {
      if (!m.alive) this.drawFallen(poses.members[i]!, memberColor(i));
    });
    sim.guards.forEach((g, i) => this.drawGuard(poses.guards[i]!, g.alive, g.mode === 'locked'));
    // The live player is the last member, so it ends up on top of its clones.
    sim.members.forEach((m, i) => {
      if (m.alive) this.drawMember(poses.members[i]!, memberColor(i), i === live, m.holding);
    });
    this.placeNumbers(sim, poses, live);
  }

  /** The seen area: a fan of rays, each cut off by the first wall it meets. */
  private drawCone(p: Pose, locked: boolean): void {
    const g = this.ground;
    const halfAngle = Math.acos(SIM.guardConeCos);
    const from = Math.atan2(p.dirY, p.dirX) - halfAngle;
    g.fillStyle(COLOR.danger, locked ? 0.24 : 0.13);
    g.beginPath();
    g.moveTo(p.x, p.y);
    for (let i = 0; i < CONE_RAYS; i++) {
      const angle = from + (2 * halfAngle * i) / (CONE_RAYS - 1);
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const reach = rayWalls(p.x, p.y, dx, dy, this.map.walls, SIM.guardVisionRange);
      g.lineTo(p.x + dx * reach, p.y + dy * reach);
    }
    g.closePath();
    g.fillPath();
  }

  private drawSite(sim: SimState): void {
    const g = this.ground;
    const { x, y, r } = this.map.site;
    const progress = Math.min(1, sim.capture / SIM.captureTicks);
    g.fillStyle(COLOR.white, sim.capturing ? 0.16 : 0.07).fillCircle(x, y, r);
    g.lineStyle(6, COLOR.white, 0.4).strokeCircle(x, y, r);
    if (progress <= 0) return;
    g.lineStyle(18, COLOR.white, sim.capturing ? 1 : 0.7);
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
    const start = SIM.memberRadius + 8;
    if (reach <= start) return;
    const alpha = aim.fire ? 0.5 : 0.24;
    this.ground
      .lineStyle(3, COLOR.white, alpha)
      .lineBetween(p.x + ux * start, p.y + uy * start, p.x + ux * reach, p.y + uy * reach)
      .fillStyle(COLOR.white, alpha + 0.15)
      .fillCircle(p.x + ux * reach, p.y + uy * reach, 5);
  }

  /** A member of the champion's team: no fill and no number, so nobody takes it for a teammate. */
  private drawOutline(p: Pose): void {
    const r = SIM.memberRadius;
    this.ground.lineStyle(3, COLOR.white, 0.45).strokeCircle(p.x, p.y, r);
    this.ground.lineBetween(p.x + p.dirX * r, p.y + p.dirY * r, p.x + p.dirX * (r + 9), p.y + p.dirY * (r + 9));
  }

  private drawFallen(p: Pose, color: number): void {
    const s = 12;
    this.ground
      .lineStyle(6, color, 0.4)
      .lineBetween(p.x - s, p.y - s, p.x + s, p.y + s)
      .lineBetween(p.x - s, p.y + s, p.x + s, p.y - s);
  }

  private drawGuard(p: Pose, alive: boolean, locked: boolean): void {
    if (!alive) {
      diamond(this.ground.lineStyle(3, COLOR.danger, 0.35), p, guardSize());
      this.ground.strokePath();
      return;
    }
    const g = this.units;
    const size = guardSize();
    const tip = size + 12;
    g.lineStyle(6, COLOR.danger, 1).lineBetween(p.x, p.y, p.x + p.dirX * tip, p.y + p.dirY * tip);
    diamond(g.fillStyle(COLOR.danger, 1).lineStyle(4, COLOR.white, 1), p, size);
    g.fillPath();
    if (locked) g.strokePath();
  }

  private drawMember(p: Pose, color: number, live: boolean, holding: boolean): void {
    const g = this.units;
    const alpha = live ? 1 : 0.72;
    const r = SIM.memberRadius;
    // The aim line already shows where the live player looks.
    if (!live) {
      const tip = r + 9;
      g.lineStyle(6, color, alpha);
      g.lineBetween(p.x, p.y, p.x + p.dirX * tip, p.y + p.dirY * tip);
    }
    g.fillStyle(color, alpha).fillCircle(p.x, p.y, r);
    if (live) g.lineStyle(5, COLOR.white, 1).strokeCircle(p.x, p.y, r + 5);
    if (holding) g.lineStyle(2, color, 0.9).strokeCircle(p.x, p.y, r + 13);
  }

  private placeNumbers(sim: SimState, poses: Poses, live: number): void {
    this.numbers.forEach((text, i) => {
      const p = poses.members[i];
      const visible = p !== undefined && sim.members[i]!.alive && !this.isCovered(sim, poses, i);
      text.setVisible(visible);
      if (visible) text.setPosition(p.x, p.y).setAlpha(i === live ? 1 : 0.85);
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

/** Adds the path only. Phaser takes the line style from before the path, so set it first. */
function diamond(g: Phaser.GameObjects.Graphics, p: Pose, size: number): void {
  g.beginPath();
  g.moveTo(p.x, p.y - size);
  g.lineTo(p.x + size, p.y);
  g.lineTo(p.x, p.y + size);
  g.lineTo(p.x - size, p.y);
  g.closePath();
}

function drawFloor(g: Phaser.GameObjects.Graphics, map: MapData): void {
  g.fillStyle(COLOR.floor, 1).fillRect(0, 0, map.width, map.height);
  g.lineStyle(2, COLOR.grid, 1);
  for (let x = GRID_STEP; x < map.width; x += GRID_STEP) g.lineBetween(x, 0, x, map.height);
  for (let y = GRID_STEP; y < map.height; y += GRID_STEP) g.lineBetween(0, y, map.width, y);
}

function drawWalls(g: Phaser.GameObjects.Graphics, map: MapData): void {
  g.fillStyle(COLOR.wall, 1);
  for (const w of map.walls) g.fillRect(w.x, w.y, w.w, w.h);
}

/** In map units. Shapes are larger than in the game, so that they can still be recognised. */
export function drawMapPreview(g: Phaser.GameObjects.Graphics, map: MapData): void {
  g.fillStyle(COLOR.floor, 1).fillRect(0, 0, map.width, map.height);
  g.fillStyle(COLOR.white, 0.25).fillCircle(map.site.x, map.site.y, map.site.r);
  g.lineStyle(12, COLOR.white, 0.9).strokeCircle(map.site.x, map.site.y, map.site.r);
  drawWalls(g, map);
  g.fillStyle(COLOR.danger, 1);
  for (const { x, y } of map.guards) {
    const s = 38;
    g.fillTriangle(x - s, y, x + s, y, x, y - s).fillTriangle(x - s, y, x + s, y, x, y + s);
  }
  g.fillStyle(memberColor(0), 1).fillCircle(map.spawn.x, map.spawn.y, 34);
}
