import type Phaser from 'phaser';
import { SIM } from '../config';
import type { SimState } from '../sim/types';
import { DEPTH, FONT, memberColor } from './palette';

/** Ticks between two points of a route. */
const EVERY = 3;

/** The routes of all members, in their colours. Where a member fell or stopped, its number stands. */
export class Trails {
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly tags: Phaser.GameObjects.Text[];
  private readonly routes: { x: number; y: number }[][] = [];

  constructor(scene: Phaser.Scene) {
    this.lines = scene.add.graphics().setDepth(DEPTH.trails);
    this.tags = Array.from({ length: SIM.maxMembers }, (_, i) => scene.add.text(0, 0, String(i + 1), {
      fontFamily: FONT, fontSize: '26px', fontStyle: 'bold',
      color: `#${memberColor(i).toString(16).padStart(6, '0')}`, stroke: '#05070c', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(DEPTH.numbers).setVisible(false));
  }

  clear(): void {
    this.routes.length = 0;
    this.lines.clear();
    this.tags.forEach((tag) => tag.setVisible(false));
  }

  /** Call after every simulation step. */
  add(sim: SimState): void {
    const last = sim.outcome !== 'running';
    sim.members.forEach((m, i) => {
      const route = this.routes[i] ??= [{ ...sim.map.spawn }];
      if (m.alive && (last || sim.tick % EVERY === 0)) route.push({ x: m.x, y: m.y });
    });
  }

  draw(sim: SimState): void {
    this.lines.clear();
    this.routes.forEach((route, i) => {
      this.lines.lineStyle(7, memberColor(i), 0.55).strokePoints(route as Phaser.Math.Vector2[]);
      const end = route.at(-1)!;
      // Living members already carry their number.
      this.tags[i]!.setVisible(!sim.members[i]!.alive).setPosition(end.x, end.y - 30);
    });
  }

  destroy(): void {
    this.lines.destroy();
    this.tags.forEach((tag) => tag.destroy());
  }
}
