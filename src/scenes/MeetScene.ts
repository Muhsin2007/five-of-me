import Phaser from 'phaser';
import { FLOW } from '../config';
import { levelTitle } from '../maps';
import type { GuardKind, MapData } from '../maps/types';
import { guardPortrait } from '../render/art';
import { TEXT } from '../render/palette';
import { line, openScreen, showHeadline } from '../render/screen';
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
  private lastTime = 0;

  constructor() {
    super('meet');
  }

  create({ kind, map, go }: MeetData): void {
    this.go = go;
    this.lock = new ClickLock(this);
    this.shownMs = 0;
    // From the start, because drawing the first picture takes a while too.
    this.lastTime = performance.now();
    openScreen(this);
    this.add.image(1230, this.scale.height / 2, guardPortrait(kind)).setDisplaySize(640, 640);
    showHeadline(this, levelTitle(map.id), kind[0]!.toUpperCase() + kind.slice(1)).setName('kind');
    line(this, 340, WORDS[kind], TEXT, 46).setName('words');

    const skip = (): void => { if (this.lock.isOpen()) this.leave(); };
    this.input.on('pointerdown', skip);
    this.input.on('pointerdownoutside', skip);
    this.input.keyboard?.on('keydown', skip);
  }

  override update(): void {
    // Real time, so that a slow computer does not make it longer.
    const now = performance.now();
    const delta = now - this.lastTime;
    this.lastTime = now;
    // The run must not begin while the player is in another window.
    if (document.hasFocus()) this.shownMs += delta;
    if (this.shownMs >= FLOW.meetMs) this.leave();
  }

  private leave(): void {
    this.scene.stop();
    this.go();
  }
}
