import Phaser from 'phaser';
import { FLOW } from '../config';
import { levelNumber } from '../maps';
import type { GuardKind, MapData } from '../maps/types';
import { guardPortrait } from '../render/art';
import { label } from '../render/label';
import { COLOR } from '../render/palette';
import { ClickLock } from './ClickLock';

export interface MeetData {
  readonly kind: GuardKind;
  readonly map: MapData;
  /** Starts the run. */
  readonly go: () => void;
}

const WORDS: Readonly<Record<GuardKind, string>> = {
  sentry: 'It shoots what it sees.',
  shield: 'Hit it from behind.',
  sniper: 'Cross while it looks at a copy.',
  scout: 'It never shoots, it calls the others.',
};

/** Introduces a new enemy before the first round of its level. Any click or key skips it. */
export class MeetScene extends Phaser.Scene {
  private go!: () => void;
  private lock!: ClickLock;
  private shownMs = 0;
  private lastTime: number | null = null;

  constructor() {
    super('meet');
  }

  create({ kind, map, go }: MeetData): void {
    this.go = go;
    this.lock = new ClickLock(this);
    this.shownMs = 0;
    this.lastTime = null;
    const { width, height } = this.scale;
    const words = 760;
    this.add.rectangle(width / 2, height / 2, width, height, COLOR.shade);
    this.add.image(470, height / 2, guardPortrait(kind)).setDisplaySize(560, 560);
    label(this, words, 330, 32, `LEVEL ${levelNumber(map.id)} - ${map.name}`, '#c4cbdb', 0);
    label(this, words, 430, 130, kind.toUpperCase(), '#ff5a66', 0).setName('kind');
    label(this, words, 545, 42, WORDS[kind], undefined, 0).setName('words');

    const skip = (): void => { if (this.lock.isOpen()) this.leave(); };
    this.input.on('pointerdown', skip);
    this.input.on('pointerdownoutside', skip);
    this.input.keyboard?.on('keydown', skip);
  }

  override update(time: number): void {
    // Real time, so that a slow computer does not make it longer.
    const delta = this.lastTime === null ? 0 : time - this.lastTime;
    this.lastTime = time;
    // The run must not begin while the player is in another window.
    if (document.hasFocus()) this.shownMs += delta;
    if (this.shownMs >= FLOW.meetMs) this.leave();
  }

  private leave(): void {
    this.scene.stop();
    this.go();
  }
}
