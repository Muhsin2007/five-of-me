import type Phaser from 'phaser';
import { HUD, SIM } from '../config';
import type { RunState } from '../sim/run';
import { Clock } from './Clock';
import { fitText } from './fit';
import { label } from './label';
import { COLOR, DARK, DEPTH, LEFT, MEMBER_RING, SECONDARY, TEXT } from './palette';
import type { Pose } from './poses';

/** From the ring of a unit to the hint beside it. */
const GAP = MEMBER_RING + 16;
const COUNTERS_GAP = 24;

/** Everything that is not part of the world: timer, counters, prompts and overlays. */
export class Hud {
  private readonly timer: Clock;
  private readonly round: Phaser.GameObjects.Text;
  private readonly guards: Phaser.GameObjects.Text;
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
    const { timer, counters, champion } = HUD;
    // The thin dark edge keeps the text readable where a cone or a route passes behind it.
    const text = (x: number, y: number, size: number, color: string): Phaser.GameObjects.Text =>
      label(scene, x, y, size, '', color, 0, 600).setStroke(DARK, 4).setDepth(DEPTH.hud);

    this.timer = new Clock(scene, timer.x + timer.w / 2, timer.y + timer.h / 2, 76);
    this.speed = text(timer.x + timer.w, timer.y + timer.h / 2 + 8, 32, SECONDARY).setText('3x');
    this.round = text(counters.x, counters.y + counters.h / 2, 32, TEXT);
    this.guards = text(counters.x, counters.y + counters.h / 2, 32, SECONDARY);
    this.champion = text(champion.x, champion.y + champion.h / 2, 26, SECONDARY);
    this.prompt = text(0, 0, 32, TEXT);
    this.shade = scene.add.graphics().setDepth(DEPTH.overlay);
    const middle = height / 2;
    this.title = label(scene, LEFT, middle - 34, 150, '', TEXT, 0, 700).setDepth(DEPTH.overlayText);
    this.subtitle = label(scene, LEFT, middle + 74, 46, '', SECONDARY, 0, 500).setDepth(DEPTH.overlayText);
    this.speed.setVisible(false);
    this.prompt.setVisible(false);
  }

  update(run: RunState, fastForward: boolean): void {
    const { sim } = run;
    const left = SIM.roundTicks - sim.tick;
    // Rounded up, so 0.0 appears only when the time is really over.
    this.timer.set((Math.ceil((left * 10) / SIM.tickRate) / 10).toFixed(1));
    this.round.setText(`Round ${run.round} of ${SIM.maxMembers}`);
    this.guards.setText(`Guards ${sim.kills} of ${sim.guards.length}`).setX(this.round.x + this.round.width + COUNTERS_GAP);
    this.speed.setVisible(fastForward);
  }

  /** Nothing of it may show while a screen is open on top, or between two rounds. */
  setVisible(visible: boolean): void {
    this.timer.setVisible(visible);
    for (const text of [this.round, this.guards, this.champion]) text.setVisible(visible);
    if (!visible) for (const text of [this.speed, this.prompt]) text.setVisible(false);
  }

  /** Show a hint beside the character, or hide it with null. */
  showPrompt(message: string | null, beside: Pose): void {
    this.prompt.setVisible(message !== null);
    if (message === null) return;
    this.prompt.setText(message);
    const fitsRight = beside.x + GAP + this.prompt.width <= this.width;
    this.prompt.setOrigin(fitsRight ? 0 : 1, 0.5);
    this.prompt.setPosition(beside.x + (fitsRight ? GAP : -GAP), beside.y);
  }

  /** The run to beat, or null without a champion. */
  showChampion(line: string | null): void {
    this.champion.setText(line ?? '');
    fitText(this.champion, HUD.champion.w);
  }

  /** The 3-2-1 after a pause. The map has to stay visible. */
  showCountdown(count: number): void {
    this.showOverlay(String(count), 'Get ready', 0.5);
  }

  showNextRound(round: number): void {
    this.showOverlay(`Round ${round}`, `Now there are ${round} of you`, 0.94);
  }

  /** Why there is nothing to see. */
  showMessage(title: string, subtitle: string): void {
    this.showOverlay(title, subtitle, 1);
    // A sentence, not a heading of one or two words.
    this.title.setFontSize(84);
  }

  hideOverlay(): void {
    this.shade.clear();
    this.title.setVisible(false);
    this.subtitle.setVisible(false);
  }

  private showOverlay(title: string, subtitle: string, shade: number): void {
    this.shade.clear().fillStyle(COLOR.background, shade).fillRect(0, 0, this.width, this.height);
    this.title.setText(title).setVisible(true);
    this.subtitle.setText(subtitle).setVisible(true);
  }
}
