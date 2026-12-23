import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { DEFAULT_NICK, NICK_CHARS, NICK_LENGTH, isBlockedNick } from '../board/nick';
import { placeAmong, playedOn } from '../board/ranking';
import { recordRun, verifyRun } from '../board/record';
import { describeResult } from '../board/text';
import type { Run } from '../board/types';
import { Button } from '../render/Button';
import { label } from '../render/label';
import { COLOR } from '../render/palette';
import { ClickLock } from './ClickLock';
import type { BoardData, ResultsData } from './navigation';
import type { PlayScene } from './PlayScene';

const KEYS_PER_ROW = 12;
const KEY = 80;
const KEY_STEP = 94;
const SLOT_STEP = 130;

/** The end of a run: the result, the place of today and the nick. */
export class ResultsScene extends Phaser.Scene {
  private nick = '';
  private lock!: ClickLock;
  private slots: Phaser.GameObjects.Text[] = [];
  private frames: Phaser.GameObjects.Rectangle[] = [];
  private message!: Phaser.GameObjects.Text;
  private saveButton!: Button;

  constructor(private readonly board: Board) {
    super('results');
  }

  create({ run }: ResultsData): void {
    this.nick = '';
    this.slots = [];
    this.frames = [];
    this.lock = new ClickLock();
    const { width, height } = this.scale;
    this.add.rectangle(width / 2, height / 2, width, height, COLOR.shade, 0.8);

    let verified: Run;
    try {
      verified = verifyRun(recordRun(run, { createdAt: Date.now(), source: 'player' }));
    } catch (error) {
      console.warn('The run did not pass verification.', error);
      this.showRejected(run.map.id);
      return;
    }
    this.showResult(verified, run.map.guards.length);
    this.showPicker(verified);
  }

  private showResult(run: Run, guards: number): void {
    const middle = this.scale.width / 2;
    const { place, of } = placeAmong(run, playedOn(this.board.runs(run.mapId), run.createdAt));
    label(this, middle, 95, run.won ? 96 : 64, describeResult(run, guards)).setName('result');
    label(this, middle, 200, 54, `You are #${place} of ${of} today`, '#ffe14a').setName('place');
  }

  private showPicker(run: Run): void {
    const middle = this.scale.width / 2;
    label(this, middle, 285, 32, 'Pick your nick', '#c4cbdb');
    for (let i = 0; i < NICK_LENGTH; i++) {
      const x = middle + (i - (NICK_LENGTH - 1) / 2) * SLOT_STEP;
      this.frames.push(this.add.rectangle(x, 375, 110, 120, COLOR.row));
      this.slots.push(label(this, x, 375, 88, ''));
    }
    const ready = this.lock.isOpen;
    [...NICK_CHARS].forEach((char, i) => {
      const column = (i % KEYS_PER_ROW) - (KEYS_PER_ROW - 1) / 2;
      const y = 500 + Math.floor(i / KEYS_PER_ROW) * KEY_STEP;
      new Button(this, middle + column * KEY_STEP, y, KEY, KEY, char, () => this.type(char), { size: 44, ready });
    });
    new Button(this, middle + 300, 375, 130, 80, 'Delete', () => this.erase(), { size: 30, ready });

    this.message = label(this, middle, 758, 30, '', '#ffe14a').setName('message');
    new Button(this, middle - 180, 825, 300, 84, 'Skip', () => this.save(run, DEFAULT_NICK), { ready });
    this.saveButton = new Button(this, middle + 180, 825, 300, 84, 'Save', () => this.save(run, this.nick), {
      fill: COLOR.own, hover: COLOR.ownHover, ready: () => ready() && this.nick.length === NICK_LENGTH,
    });
    this.showNick();
  }

  private showRejected(mapId: string): void {
    const middle = this.scale.width / 2;
    label(this, middle, 360, 52, 'This run could not be verified, so it was not saved.').setName('message');
    const ready = this.lock.isOpen;
    new Button(this, middle - 180, 520, 300, 84, 'Leaderboard', () => this.openBoard({ mapId, ownId: null }), { ready });
    new Button(this, middle + 180, 520, 300, 84, 'Play again', () => this.playAgain(), {
      fill: COLOR.own, hover: COLOR.ownHover, ready,
    });
  }

  private type(char: string): void {
    if (this.nick.length < NICK_LENGTH) this.nick += char;
    this.showNick();
  }

  private erase(): void {
    this.nick = this.nick.slice(0, -1);
    this.showNick();
  }

  private showNick(): void {
    this.message.setText('');
    this.slots.forEach((slot, i) => slot.setText(this.nick[i] ?? ''));
    this.frames.forEach((frame, i) => frame.setStrokeStyle(5, i === this.nick.length ? 0xffe14a : COLOR.buttonHover));
    this.saveButton.setAlpha(this.nick.length === NICK_LENGTH ? 1 : 0.4);
  }

  private save(run: Run, nick: string): void {
    if (isBlockedNick(nick)) {
      this.nick = '';
      this.showNick();
      this.message.setText('Please pick another nick');
      return;
    }
    // The board verifies the run once more before it keeps it.
    const { run: saved } = this.board.add({ ...run, nick });
    this.openBoard({ mapId: saved.mapId, ownId: saved.id });
  }

  private openBoard(data: BoardData): void {
    this.scene.start('board', data);
  }

  private playAgain(): void {
    this.scene.stop();
    (this.scene.get('play') as PlayScene).startRun();
  }
}
