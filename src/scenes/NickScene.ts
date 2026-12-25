import Phaser from 'phaser';
import { NICK_CHARS, isBlockedNick } from '../board/nick';
import { loadLastNick, saveLastNick } from '../booth/lastNick';
import { Button, PAD } from '../render/Button';
import { Menu } from '../render/Menu';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { COLOR, LEFT, TEXT } from '../render/palette';
import { heading, line, openScreen } from '../render/screen';
import { ClickLock } from './ClickLock';
import type { FinishedRun } from './FinishedRun';
import { isLevelWon, open, type FinishedData, type NickData } from './navigation';
import { boardOf } from './ResultsScene';

const KEYS_PER_ROW = 12;
const KEY = { width: 72, height: 72, step: 88, x: LEFT - PAD + 36, y: 440 } as const;
const FIELD = { y: 262, width: KEYS_PER_ROW * KEY.step - 16, height: 110 } as const;

/** Opened from the results. The name goes on the leaderboard together with the run. */
export class NickScene extends Phaser.Scene {
  private nick = '';
  /** The nick is the one of last time: the first key replaces it. */
  private offered = false;
  private finished!: FinishedRun;
  private back: NickData['back'];
  private lock!: ClickLock;
  private field!: Phaser.GameObjects.Text;
  private message!: Phaser.GameObjects.Text;
  private saveButton!: Button;
  private menu!: Menu;

  constructor() {
    super('nick');
  }

  create({ finished, back }: NickData): void {
    this.nick = loadLastNick();
    this.offered = this.nick !== '';
    this.finished = finished;
    this.back = back;
    this.lock = new ClickLock(this);
    const ready = this.lock.isOpen;
    openScreen(this);
    heading(this, 'Your name');
    this.add.rectangle(LEFT - PAD, FIELD.y, FIELD.width, FIELD.height, COLOR.quiet).setOrigin(0, 0.5);
    this.field = label(this, LEFT, FIELD.y, 80, '', TEXT, 0, 700).setName('nick');
    this.message = line(this, 352, '', TEXT, 28).setName('message');

    // Enter saves, wherever the mouse is.
    const menu = this.menu = new Menu(this, { enter: false });
    const [save] = menu.list(this, [
      { text: 'Save', onClick: () => this.save() },
      { text: 'Back', onClick: () => open(this, { key: back ?? 'results', data: { finished } satisfies FinishedData }) },
    ], { y: 720, ready });
    this.saveButton = save!;
    [...NICK_CHARS].forEach((char, i) => {
      const x = KEY.x + (i % KEYS_PER_ROW) * KEY.step;
      const y = KEY.y + Math.floor(i / KEYS_PER_ROW) * KEY.step;
      menu.add(new Button(this, x, y, char, () => this.type(char), { align: 'center', width: KEY.width, height: KEY.height, ready }));
    });
    menu.add(new Button(this, LEFT + FIELD.width + 20, FIELD.y, 'Delete', () => this.erase(), { size: 36, ready }));

    // Typing on a keyboard works too, but is never needed.
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => this.onKey(event));
    this.showNick();
    menu.selectFirst();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    // Otherwise Safari leaves the page on Backspace, and Firefox opens its search on some characters.
    if (event.key === 'Backspace' || event.key.length === 1) event.preventDefault();
    if (!this.lock.isOpen()) return;
    if (event.key === 'Backspace') this.erase();
    else if (event.key === 'Enter' && !event.repeat && this.canSave()) this.save();
    else {
      // The code finds the letter on a keyboard set to another alphabet.
      const typed = [event.key.toUpperCase(), event.code.replace(/^(Key|Digit)/, '')];
      const char = typed.find((c) => c.length === 1 && NICK_CHARS.includes(c));
      if (char) this.type(char);
      // What Enter does now.
      this.menu.selectFirst();
    }
  }

  private canSave(): boolean {
    return this.nick !== '' && !isBlockedNick(this.nick);
  }

  private type(char: string): void {
    this.nick = this.offered ? char : this.nick + char;
    this.offered = false;
    this.showNick();
  }

  private erase(): void {
    this.nick = this.offered ? '' : this.nick.slice(0, -1);
    this.offered = false;
    this.showNick();
  }

  private showNick(): void {
    this.field.setText(this.nick);
    fitText(this.field, FIELD.width - 2 * PAD, true);
    this.message.setText(isBlockedNick(this.nick) ? 'Please pick another name' : '');
    this.saveButton.setDisabled(!this.canSave());
  }

  private save(): void {
    const saved = this.finished.save(this.nick);
    if (!saved) {
      this.message.setText('Reset the tuning values first');
      return;
    }
    saveLastNick(this.nick);
    if (this.back) open(this, { key: this.back, data: { finished: this.finished } satisfies FinishedData });
    else open(this, { key: 'board', data: boardOf(saved, isLevelWon(this, this.finished)) });
  }
}
