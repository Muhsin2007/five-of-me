import type Phaser from 'phaser';
import { SIM } from '../config';
import type { RunState } from '../sim/run';
import { COLOR, DEPTH, FONT } from './palette';
import type { Pose } from './poses';

const LOW_TIME_TICKS = 3 * SIM.tickRate;

/** Everything that is not part of the world: timer, counters, prompts and overlays. */
export class Hud {
  private readonly timer: Phaser.GameObjects.Text;
  private readonly status: Phaser.GameObjects.Text;
  private readonly speed: Phaser.GameObjects.Text;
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
    const plate = scene.add.graphics().setDepth(DEPTH.hud);
    plate.fillStyle(COLOR.shade, 0.6).fillRoundedRect(middle - 110, 6, 220, 84, 18);

    const text = (x: number, y: number, size: number, depth: number): Phaser.GameObjects.Text =>
      scene.add
        .text(x, y, '', {
          fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: '#ffffff',
          stroke: '#05070c', strokeThickness: Math.round(size / 6),
        })
        .setDepth(depth);

    this.timer = text(middle, 48, 76, DEPTH.hud).setOrigin(0.5);
    this.speed = text(middle + 126, 48, 40, DEPTH.hud).setOrigin(0, 0.5).setText('3x');
    this.status = text(24, 18, 30, DEPTH.hud);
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

  showStart(): void {
    this.showOverlay('Click to start', 'Take the circle in 12 seconds', 0.35);
  }

  showNextRound(round: number): void {
    this.showOverlay(`ROUND ${round}`, `now there are ${round} of you`, 0.45);
  }

  showResult(run: RunState): void {
    const { sim } = run;
    const seconds = (sim.tick / SIM.tickRate).toFixed(2);
    const title = sim.outcome === 'won'
      ? `${sim.members.length} of me - ${seconds} s`
      : `The site held. Kills ${sim.kills}/${sim.guards.length}`;
    this.showOverlay(title, 'Click to play again', 0.65);
  }

  hideOverlay(): void {
    this.shade.clear();
    this.title.setVisible(false);
    this.subtitle.setVisible(false);
  }

  private showOverlay(title: string, subtitle: string, shade: number): void {
    this.shade.clear().fillStyle(COLOR.shade, shade).fillRect(0, 0, this.width, this.height);
    this.title.setText(title).setVisible(true);
    this.subtitle.setText(subtitle).setVisible(subtitle !== '');
  }
}
