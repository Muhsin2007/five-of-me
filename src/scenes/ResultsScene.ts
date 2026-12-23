import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { DEFAULT_NICK, NICK_CHARS, isBlockedNick } from '../board/nick';
import { placeAmong, playedOn } from '../board/ranking';
import { recordRun, verifyRun } from '../board/record';
import { describeResult } from '../board/text';
import type { Run } from '../board/types';
import { isTuned } from '../config';
import { Button } from '../render/Button';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { COLOR } from '../render/palette';
import type { RunState } from '../sim/run';
import { ClickLock } from './ClickLock';
import type { BoardData, ResultsData } from './navigation';
import type { PlayScene } from './PlayScene';

const KEYS_PER_ROW = 12;
const KEY = 80;
const KEY_STEP = 94;
const FIELD_WIDTH = 900;

/** The end of a run: the result, the place of today and the nick. */
export class ResultsScene extends Phaser.Scene {
  private nick = '';
  private lock!: ClickLock;
  private field!: Phaser.GameObjects.Text;
  private message!: Phaser.GameObjects.Text;
  private saveButton!: Button;

  constructor(private readonly board: Board) {
    super('results');
  }

  create({ run }: ResultsData): void {
    this.nick = '';
    this.lock = new ClickLock(this);
    const { width, height } = this.scale;
    this.add.rectangle(width / 2, height / 2, width, height, COLOR.shade, 0.8);

    let verified: Run;
    try {
      verified = verifyRun(recordRun(run, { createdAt: Date.now(), source: 'player' }));
    } catch (error) {
      console.warn('The run did not pass verification.', error);
      this.showRejected(run);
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
    this.add.rectangle(middle - 90, 375, FIELD_WIDTH, 100, COLOR.row).setStrokeStyle(5, 0xffe14a);
    this.field = label(this, middle - 90, 375, 60, '').setName('nick');
    const ready = this.lock.isOpen;
    [...NICK_CHARS].forEach((char, i) => {
      const column = (i % KEYS_PER_ROW) - (KEYS_PER_ROW - 1) / 2;
      const y = 500 + Math.floor(i / KEYS_PER_ROW) * KEY_STEP;
      new Button(this, middle + column * KEY_STEP, y, KEY, KEY, char, () => this.type(char), { size: 44, ready });
    });
    new Button(this, middle + 460, 375, 160, 100, 'Delete', () => this.erase(), { size: 30, ready });

    this.message = label(this, middle, 758, 30, '', '#ffe14a').setName('message');
    new Button(this, middle - 180, 825, 300, 84, 'Skip', () => this.save(run, DEFAULT_NICK), { ready });
    this.saveButton = new Button(this, middle + 180, 825, 300, 84, 'Save', () => this.save(run, this.nick), {
      fill: COLOR.own, hover: COLOR.ownHover, ready: () => ready() && this.canSave(),
    });
    // Typing on a keyboard works too, but is never needed.
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => this.onKey(event, run));
    this.showNick();
  }

  private onKey(event: KeyboardEvent, run: Run): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    // Otherwise Safari leaves the page on Backspace, and Firefox opens its search on some characters.
    if (event.key === 'Backspace' || event.key.length === 1) event.preventDefault();
    if (!this.lock.isOpen()) return;
    if (event.key === 'Backspace') this.erase();
    else if (event.key === 'Enter' && !event.repeat && this.canSave()) this.save(run, this.nick);
    else {
      // The code finds the letter on a keyboard set to another alphabet.
      const typed = [event.key.toUpperCase(), event.code.replace(/^(Key|Digit)/, '')];
      const char = typed.find((c) => c.length === 1 && NICK_CHARS.includes(c));
      if (char) this.type(char);
    }
  }

  private canSave(): boolean {
    return this.nick !== '' && !isBlockedNick(this.nick);
  }

  private showRejected(run: RunState): void {
    const mapId = run.map.id;
    const middle = this.scale.width / 2;
    const text = run.practice ? 'This was a practice run, so it was not saved.' : 'This run could not be verified, so it was not saved.';
    label(this, middle, 360, 52, text).setName('message');
    const ready = this.lock.isOpen;
    new Button(this, middle - 180, 520, 300, 84, 'Leaderboard', () => this.openBoard({ mapId, ownId: null }), { ready });
    new Button(this, middle + 180, 520, 300, 84, 'Play again', () => this.playAgain(), {
      fill: COLOR.own, hover: COLOR.ownHover, ready,
    });
  }

  private type(char: string): void {
    this.nick += char;
    this.showNick();
  }

  private erase(): void {
    this.nick = this.nick.slice(0, -1);
    this.showNick();
  }

  private showNick(): void {
    this.field.setText(this.nick);
    fitText(this.field, FIELD_WIDTH - 40, true);
    this.message.setText(isBlockedNick(this.nick) ? 'Please pick another nick' : '');
    this.saveButton.setAlpha(this.canSave() ? 1 : 0.4);
  }

  private save(run: Run, nick: string): void {
    if (isTuned()) {
      this.message.setText('Reset the tuning values first');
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
