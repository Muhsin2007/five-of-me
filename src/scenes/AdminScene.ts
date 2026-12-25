import Phaser from 'phaser';
import { isBoothMode, setBoothMode } from '../booth/boothMode';
import { loadDefaultMap, saveDefaultMap } from '../booth/defaultMap';
import type { Board } from '../board/Board';
import { runsToCsv } from '../board/csv';
import { compareRuns, playedOn } from '../board/ranking';
import { statsByMap } from '../board/stats';
import { describeResult } from '../board/text';
import type { Run } from '../board/types';
import { MAPS, getMap } from '../maps';
import { Button, type ButtonOptions } from '../render/Button';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { Menu } from '../render/Menu';
import { LEFT, RIGHT, SECONDARY, TEXT } from '../render/palette';
import { heading, openScreen } from '../render/screen';
import { ClickLock } from './ClickLock';
import { leaveTo, playScene } from './navigation';

const PAGE = 8;
const FIRST_ROW = 332;
const ROW_STEP = 48;
const WIDTH = RIGHT - LEFT;
/** Between two words of the bottom row. */
const GAP = 30;
const NOT_KEPT = 'Storage is unavailable, so this was not kept';

/** For the staff of the booth. Opened by holding the bottom left corner of the main menu. */
export class AdminScene extends Phaser.Scene {
  private mapId!: string;
  private page = 0;
  private lock!: ClickLock;
  private menu!: Menu;
  /** The question on screen, or null. While it is open, only its two buttons exist. */
  private question: { text: string; onYes: () => void } | null = null;
  private notice = '';
  private shown = 0;
  private content: { destroy(): void }[] = [];

  constructor(private readonly board: Board) {
    super('admin');
  }

  create(): void {
    this.mapId = playScene(this).run.map.id;
    this.page = 0;
    this.question = null;
    this.notice = '';
    this.content = [];
    this.lock = new ClickLock(this);
    this.menu = new Menu(this);
    openScreen(this);
    heading(this, 'Booth admin', 78);
    this.show();
  }

  override update(): void {
    if (this.shown !== this.board.revision) this.show();
  }

  private show(): void {
    this.shown = this.board.revision;
    const selected = this.menu.selected?.name;
    this.menu.clear();
    this.content.forEach((item) => item.destroy());
    this.content = [];
    if (this.question) this.showQuestion(this.question);
    else this.showLists();
    // The first choice of a question is the one that deletes nothing.
    this.menu.selectNamed(selected ?? 'Main menu');
  }

  private showLists(): void {
    const { mapId } = this;
    MAPS.forEach(({ id, name }, i) => {
      this.button(LEFT + i * 60, 160, `${i + 1}`, () => { this.mapId = id; this.page = 0; this.refresh(); }, { name, size: 36, height: 56 })
        .setQuiet(id !== mapId);
    });
    this.text(LEFT + 9 * 60 + 20, 160, 36, getMap(mapId).name).setName('level');

    const played = this.board.played;
    const [stats] = statsByMap(played, [mapId]);
    if (stats) {
      const median = stats.medianWinSeconds === null ? '-' : `${stats.medianWinSeconds.toFixed(2)} s`;
      const bySize = stats.winsByMembers.map((wins, i) => `${i + 1}: ${wins}`).join('   ');
      this.text(LEFT, 222, 28, `Runs: ${stats.runs}, wins: ${stats.wins}, median win ${median}`).setName('stats');
      this.text(LEFT, 264, 28, `Wins by team size   ${bySize}`, SECONDARY);
    }

    const runs = played.filter((run) => run.mapId === mapId).sort(compareRuns);
    const pages = Math.max(1, Math.ceil(runs.length / PAGE));
    this.page = Math.min(this.page, pages - 1);
    runs.slice(this.page * PAGE, (this.page + 1) * PAGE).forEach((run, i) => this.addRow(run, FIRST_ROW + i * ROW_STEP));
    if (runs.length === 0) this.text(LEFT, FIRST_ROW, 30, 'No runs of players on this level', SECONDARY);
    if (pages > 1) {
      this.text(RIGHT - 340, 264, 28, `Page ${this.page + 1} of ${pages}`, SECONDARY, 1);
      this.button(RIGHT - 110, 264, 'Previous', () => this.turn(-1, pages), { name: 'previous page', size: 28, height: 48, align: 'right' });
      this.button(RIGHT, 264, 'Next', () => this.turn(1, pages), { name: 'next page', size: 28, height: 48, align: 'right' });
    }

    const today = playedOn(played, Date.now());
    const isDefault = loadDefaultMap() === mapId;
    this.text(LEFT, 762, 28, this.notice, TEXT).setName('notice');
    const booth = isBoothMode();
    const { right } = this.button(LEFT, 835, 'Main menu', () => leaveTo(this, 'menu'));
    const level = this.button(right + GAP, 835, isDefault ? 'Default level' : 'Make default', () => this.makeDefault(), { name: 'default level' });
    const mode = this.button(level.right + GAP, 835, `Booth mode: ${booth ? 'on' : 'off'}`, () => this.switchBooth(!booth), { name: 'booth mode' });
    const csv = this.button(mode.right + GAP, 835, 'Export CSV', () => this.exportCsv(played));
    this.button(csv.right + GAP, 835, 'Clear today', () => this.ask(
      `Delete all runs of today (${today.length}), on every level?`, () => this.remove(today)));
  }

  private showQuestion({ text, onYes }: { text: string; onYes: () => void }): void {
    fitText(this.text(LEFT, 260, 46, text).setName('question'), WIDTH);
    this.text(LEFT, 325, 32, 'This cannot be undone.', SECONDARY);
    this.button(LEFT, 440, 'Cancel', () => this.answer(() => {}), { size: 46 });
    this.button(LEFT, 506, 'Delete', () => this.answer(onYes), { size: 46 });
  }

  private addRow(run: Run, y: number): void {
    const { nick, createdAt } = run;
    fitText(this.text(LEFT, y, 28, nick), 380);
    this.text(LEFT + 420, y, 28, describeResult(run, getMap(run.mapId).guards.length));
    this.text(LEFT + 940, y, 24, new Date(createdAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }), SECONDARY);
    this.button(RIGHT, y, 'Delete', () => this.ask(`Delete the run of ${nick}?`, () => this.remove([run])), {
      name: `delete ${run.id}`, size: 28, height: 44, align: 'right',
    });
  }

  private ask(text: string, onYes: () => void): void {
    this.question = { text, onYes };
    this.refresh();
  }

  private answer(action: () => void): void {
    this.question = null;
    this.notice = '';
    action();
    this.show();
  }

  private remove(runs: readonly Run[]): void {
    void this.board.remove(runs.map((run) => run.id));
    this.notice = this.board.persistent ? `Deleted: ${runs.length}` : 'Storage is unavailable: deleted runs may come back';
  }

  private makeDefault(): void {
    const kept = saveDefaultMap(this.mapId);
    playScene(this).freeLevel = this.mapId;
    this.notice = kept ? `Levels opens with ${getMap(this.mapId).name}` : NOT_KEPT;
    this.show();
  }

  private switchBooth(on: boolean): void {
    if (!setBoothMode(on)) this.notice = NOT_KEPT;
    else this.notice = on ? 'Every new visitor starts at level 1' : 'The Challenge goes on where the last visitor stopped';
    this.show();
  }

  private exportCsv(runs: readonly Run[]): void {
    const url = URL.createObjectURL(new Blob([runsToCsv(runs)], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `five-of-me-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    // The browser needs the address a little longer than the click lasts.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    this.notice = `Exported: ${runs.length}`;
    this.show();
  }

  private turn(by: number, pages: number): void {
    this.page = (this.page + by + pages) % pages;
    this.refresh();
  }

  private refresh(): void {
    this.notice = '';
    this.show();
  }

  private text(x: number, y: number, size: number, content: string, color?: string, originX = 0): Phaser.GameObjects.Text {
    const item = label(this, x, y, size, content, color, originX);
    this.content.push(item);
    return item;
  }

  private button(x: number, y: number, text: string, onClick: () => void, options: ButtonOptions = {}): Button {
    const button = this.menu.add(new Button(this, x, y, text, onClick, { size: 36, ready: this.lock.isOpen, ...options }));
    this.content.push(button);
    return button;
  }
}
