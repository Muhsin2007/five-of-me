import type Phaser from 'phaser';
import { HUD, SIM } from '../config';
import type { RunState } from '../sim/run';
import { fitText } from './fit';
import { COLOR, DEPTH, FONT, MEMBER_RING } from './palette';
import type { Pose } from './poses';

const LOW_TIME_TICKS = 3 * SIM.tickRate;

function isBehind({ x, y, w, h }: typeof HUD.timer, unit: Pose): boolean {
  const r = MEMBER_RING;
  return unit.x > x - r && unit.x < x + w + r && unit.y > y - r && unit.y < y + h + r;
}

/** Everything that is not part of the world: timer, counters, prompts and overlays. */
export class Hud {
  private readonly plate: Phaser.GameObjects.Graphics;
  private readonly timer: Phaser.GameObjects.Text;
  private readonly status: Phaser.GameObjects.Text;
  private readonly speed: Phaser.GameObjects.Text;
  private readonly champion: Phaser.GameObjects.Text;
  private readonly prompt: Phaser.GameObjects.Text;
  private readonly shade: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly subtitle: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    private readonly width: number,
    private readonly height: number,
  ) {
    const middle = width / 2;
    this.plate = scene.add.graphics().setDepth(DEPTH.hud);
    const { timer, counters, champion } = HUD;
    this.plate.fillStyle(COLOR.shade, 0.72).fillRoundedRect(timer.x, timer.y, timer.w, timer.h, 18);

    const text = (x: number, y: number, size: number, depth: number): Phaser.GameObjects.Text =>
      scene.add
        .text(x, y, '', {
          fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: '#ffffff',
          stroke: '#05070c', strokeThickness: Math.round(size / 6),
        })
        .setDepth(depth);

    this.timer = text(timer.x + timer.w / 2, timer.y + timer.h / 2, 76, DEPTH.hud).setOrigin(0.5);
    this.speed = text(timer.x + timer.w + 16, timer.y + timer.h / 2, 40, DEPTH.hud).setOrigin(0, 0.5).setText('3x');
    this.status = text(counters.x + 8, counters.y + counters.h / 2, 30, DEPTH.hud).setOrigin(0, 0.5);
    this.champion = text(champion.x + 8, champion.y + champion.h / 2, 24, DEPTH.hud).setOrigin(0, 0.5).setColor('#c4cbdb');
    this.prompt = text(0, 0, 34, DEPTH.hud).setOrigin(0, 0.5);
    this.shade = scene.add.graphics().setDepth(DEPTH.overlay);
    this.title = text(middle, height / 2 - 34, 84, DEPTH.overlayText).setOrigin(0.5);
    this.subtitle = text(middle, height / 2 + 62, 44, DEPTH.overlayText).setOrigin(0.5);
    this.speed.setVisible(false);
    this.prompt.setVisible(false);
  }

  update(run: RunState, fastForward: boolean): void {
    const { sim } = run;
    const left = SIM.roundTicks - sim.tick;
    // Rounded up, so 0.0 appears only when the time is really over.
    this.timer.setText((Math.ceil((left * 10) / SIM.tickRate) / 10).toFixed(1));
    this.timer.setColor(left <= LOW_TIME_TICKS ? '#ffe14a' : '#ffffff');
    this.status.setText(
      `Round ${run.round}/${SIM.maxMembers}   Guards ${sim.kills}/${sim.guards.length}`,
    );
    this.speed.setVisible(fastForward);
    // Nobody may disappear behind the timer.
    this.plate.setAlpha(sim.members.some((m) => m.alive && isBehind(HUD.timer, m)) ? 0.45 : 1);
  }

  /** Show a hint beside the character, or hide it with null. */
  showPrompt(message: string | null, beside: Pose): void {
    this.prompt.setVisible(message !== null);
    if (message === null) return;
    this.prompt.setText(message);
    const gap = 44;
    const fitsRight = beside.x + gap + this.prompt.width <= this.width;
    this.prompt.setOrigin(fitsRight ? 0 : 1, 0.5);
    this.prompt.setPosition(beside.x + (fitsRight ? gap : -gap), beside.y);
  }

  /** The run to beat, or null without a champion. */
  showChampion(line: string | null): void {
    this.champion.setText(line ?? '');
    fitText(this.champion, HUD.champion.w - 16);
  }

  /** The 3-2-1 after a pause. */
  showCountdown(count: number): void {
    this.showOverlay(String(count), 'Get ready', 0.35);
  }

  showNextRound(round: number): void {
    this.showOverlay(`ROUND ${round}`, `now there are ${round} of you`, 0.45);
  }

  hideOverlay(): void {
    this.shade.clear();
    this.title.setVisible(false);
    this.subtitle.setVisible(false);
  }

  /** `y` is the middle of the title. */
  showOverlay(title: string, subtitle: string, shade: number, y = this.height / 2 - 34): void {
    this.shade.clear().fillStyle(COLOR.shade, shade).fillRect(0, 0, this.width, this.height);
    this.title.setText(title).setY(y).setVisible(true);
    this.subtitle.setText(subtitle).setY(y + 96).setVisible(subtitle !== '');
  }
}
