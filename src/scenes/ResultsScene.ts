import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { NICK_CHARS, isBlockedNick } from '../board/nick';
import { placeAmong, playedOn } from '../board/ranking';
import { describeResult } from '../board/text';
import type { Run } from '../board/types';
import { getMap } from '../maps';
import { Button } from '../render/Button';
import { portraitKey } from '../render/art';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { COLOR } from '../render/palette';
import { ClickLock } from './ClickLock';
import type { FinishedRun } from './FinishedRun';
import { isLevelWon, leaveTo, nextLevel, open, startRun, type BoardData, type FinishedData } from './navigation';

const KEYS_PER_ROW = 12;
const KEY = 80;
const KEY_STEP = 94;
const FIELD_WIDTH = 900;
/** The members who took part stand beside the result. */
const TEAM = { x: 1230, y: 122, size: 220, step: 118 } as const;
const RESULT = { x: 500, width: 880 } as const;

/** The end of a run: the result, the place of today and the nick. */
export class ResultsScene extends Phaser.Scene {
  private nick = '';
  private finished!: FinishedRun;
  private lock!: ClickLock;
  private field!: Phaser.GameObjects.Text;
  private message!: Phaser.GameObjects.Text;
  private saveButton!: Button;

  constructor(private readonly board: Board) {
    super('results');
  }

  create({ finished }: FinishedData): void {
    this.nick = '';
    this.finished = finished;
    this.lock = new ClickLock(this);
    const { width, height } = this.scale;
    this.add.rectangle(width / 2, height / 2, width, height, COLOR.shade, 0.8);

    const { record, mapId } = finished;
    if (!record) return this.showRejected();
    this.showResult(record, getMap(mapId).guards.length);
    this.showPicker();
  }

  private showResult(run: Run, guards: number): void {
    const { place, of } = placeAmong(run, playedOn(this.board.runs(run.mapId), run.createdAt));
    const result = label(this, RESULT.x, 95, run.won ? 96 : 64, describeResult(run, guards)).setName('result');
    // Smaller instead of cut off: every part of the result counts.
    result.setScale(Math.min(1, RESULT.width / result.width));
    for (let i = 0; i < run.members; i++) {
      const x = TEAM.x + (i - (run.members - 1) / 2) * TEAM.step;
      this.add.image(x, TEAM.y, portraitKey(i)).setDisplaySize(TEAM.size, TEAM.size);
    }
    label(this, RESULT.x, 200, 54, `You are #${place} of ${of} today`, '#ffe14a').setName('place');
  }

  private showPicker(): void {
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
    // After a win in the Challenge there is one more button, which is then the main one.
    const won = isLevelWon(this, this.finished);
    const main = { fill: COLOR.own, hover: COLOR.ownHover };
    const at = (column: number): number => middle + (column - (won ? 2 : 1.5)) * (won ? 292 : 310);
    // Leaving means the same as Skip: the result counts under the default nick.
    const leave = (go: () => void) => () => { this.finished.save(); go(); };
    new Button(this, at(0), 825, 280, 84, 'Main menu', leave(() => leaveTo(this, 'menu')), { ready });
    new Button(this, at(1), 825, 280, 84, 'Play again', leave(() => startRun(this, this.finished.mapId)), { ready });
    new Button(this, at(2), 825, 280, 84, 'Skip', () => this.save(), { ready });
    this.saveButton = new Button(this, at(3), 825, 280, 84, 'Save', () => this.save(this.nick), {
      ...(won ? {} : main), ready: () => ready() && this.canSave(),
    });
    if (won) new Button(this, at(4), 825, 280, 84, 'Next level', () => this.goOn(), { ...main, ready });
    // Typing on a keyboard works too, but is never needed.
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => this.onKey(event));
    this.showNick();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    // Otherwise Safari leaves the page on Backspace, and Firefox opens its search on some characters.
    if (event.key === 'Backspace' || event.key.length === 1) event.preventDefault();
    if (!this.lock.isOpen()) return;
    if (event.key === 'Backspace') this.erase();
    else if (event.key === 'Enter' && !event.repeat && this.canSave()) this.save(this.nick);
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

  private showRejected(): void {
    const { mapId, practice } = this.finished;
    const middle = this.scale.width / 2;
    const text = practice ? 'This was a practice run, so it was not saved.' : 'This run could not be verified, so it was not saved.';
    label(this, middle, 360, 52, text).setName('message');
    const ready = this.lock.isOpen;
    new Button(this, middle - 330, 520, 300, 84, 'Main menu', () => leaveTo(this, 'menu'), { ready });
    new Button(this, middle, 520, 300, 84, 'Leaderboard', () => this.openBoard({ mapId, ownId: null }), { ready });
    new Button(this, middle + 330, 520, 300, 84, 'Play again', () => startRun(this, mapId), {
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

  private save(nick?: string): void {
    const saved = this.finished.save(nick);
    if (saved) this.openBoard({ mapId: saved.mapId, ownId: saved.id, wonLevel: isLevelWon(this, this.finished) });
    else this.message.setText('Reset the tuning values first');
  }

  /** A nick that has been typed is not lost. */
  private goOn(): void {
    this.finished.save(this.canSave() ? this.nick : undefined);
    nextLevel(this, this.finished.mapId);
  }

  private openBoard(data: BoardData): void {
    open(this, { key: 'board', data });
  }
}
