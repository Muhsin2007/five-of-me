import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { describeResult } from '../board/text';
import { applyWaitingUpdate } from '../pwa';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { DARK, DEPTH, SECONDARY, TEXT } from '../render/palette';
import { Showreel } from '../render/Showreel';
import type { Run } from '../board/types';
import { playScene } from './navigation';

/**
 * What an empty booth shows: the best run of the day on the whole screen. It is
 * opened by the IdleScene after a while in the main menu, and closed there by
 * any input.
 */
export class AttractScene extends Phaser.Scene {
  private reel!: Showreel;

  constructor(private readonly board: Board) {
    super('attract');
  }

  create(): void {
    this.input.setDefaultCursor('default');
    const { map } = playScene(this).run;
    const text = (x: number, content: string, color: string, originX = 0): Phaser.GameObjects.Text =>
      label(this, x, this.scale.height - 41, 32, content, color, originX, 600).setStroke(DARK, 4).setDepth(DEPTH.hud);
    const { width } = this.scale;
    text(width - 28, 'Click to play', TEXT, 1);
    const nick = text(28, '', TEXT).setName('caption');
    const result = text(28, '', SECONDARY).setName('result');
    this.reel = new Showreel(this, this.board, map.id, (playback) => {
      const run: Run | undefined = playback?.record;
      nick.setText(run ? (run.source === 'demo' ? 'Demo' : run.nick) : '');
      fitText(nick, 420);
      result.setText(run ? describeResult(run, map.guards.length) : '').setX(nick.x + nick.width + 24);
    });
  }

  override update(time: number): void {
    // Only here and in the main menu, where nobody is playing.
    applyWaitingUpdate();
    this.reel.update(time);
  }
}
