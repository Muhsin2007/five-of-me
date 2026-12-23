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
import { COLOR } from '../render/palette';
import { ClickLock } from './ClickLock';
import { leaveTo, playScene } from './navigation';

const PAGE = 8;
const FIRST_ROW = 300;
const ROW_STEP = 52;
const LEFT = 130;
const WIDTH = 1340;
const NOT_KEPT = 'Storage is unavailable, so this was not kept';

/** For the staff of the booth. Opened by holding the bottom left corner of the main menu. */
export class AdminScene extends Phaser.Scene {
  private mapId!: string;
  private page = 0;
  private lock!: ClickLock;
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
    const { width, height } = this.scale;
    this.add.rectangle(width / 2, height / 2, width, height, COLOR.shade);
    label(this, width / 2, 50, 48, 'BOOTH ADMIN');
    this.show();
  }

  override update(): void {
    if (this.shown !== this.board.revision) this.show();
  }

  private show(): void {
    this.shown = this.board.revision;
    this.content.forEach((item) => item.destroy());
    this.content = [];
    if (this.question) this.showQuestion(this.question);
    else this.showLists();
  }

  private showLists(): void {
    const { mapId } = this;
    MAPS.forEach(({ id, name }, i) => {
      this.button(LEFT + 34 + i * 80, 125, 68, `${i + 1}`, () => { this.mapId = id; this.page = 0; this.refresh(); },
        { name, fill: id === mapId ? COLOR.buttonHover : COLOR.row });
    });
    this.text(LEFT + 9 * 80 + 20, 125, 36, getMap(mapId).name).setName('level');

    const played = this.board.played;
    const [stats] = statsByMap(played, [mapId]);
    if (stats) {
      const median = stats.medianWinSeconds === null ? '-' : `${stats.medianWinSeconds.toFixed(2)} s`;
      const bySize = stats.winsByMembers.map((wins, i) => `${i + 1}: ${wins}`).join('   ');
      this.text(LEFT, 195, 28, `Runs: ${stats.runs}, wins: ${stats.wins}, median win ${median}`).setName('stats');
      this.text(LEFT, 238, 26, `Wins by team size   ${bySize}`, '#c4cbdb');
    }

    const runs = played.filter((run) => run.mapId === mapId).sort(compareRuns);
    const pages = Math.max(1, Math.ceil(runs.length / PAGE));
    this.page = Math.min(this.page, pages - 1);
    runs.slice(this.page * PAGE, (this.page + 1) * PAGE).forEach((run, i) => this.addRow(run, FIRST_ROW + i * ROW_STEP));
    if (runs.length === 0) this.text(LEFT, FIRST_ROW, 30, 'No runs of players on this level', '#c4cbdb');
    if (pages > 1) {
      this.text(LEFT + WIDTH - 150, 215, 28, `${this.page + 1} / ${pages}`, '#c4cbdb', 0.5);
      this.button(LEFT + WIDTH - 260, 215, 80, '<', () => this.turn(-1, pages), { name: 'previous page' });
      this.button(LEFT + WIDTH - 40, 215, 80, '>', () => this.turn(1, pages), { name: 'next page' });
    }

    const today = playedOn(played, Date.now());
    const isDefault = loadDefaultMap() === mapId;
    this.text(this.scale.width / 2, 755, 26, this.notice, '#ffe14a', 0.5).setName('notice');
    const booth = isBoothMode();
    this.button(240, 825, 220, 'Main menu', () => leaveTo(this, 'menu'), { fill: COLOR.own, hover: COLOR.ownHover });
    this.button(500, 825, 270, isDefault ? 'Default level' : 'Make default', () => this.makeDefault(), { name: 'default level' });
    this.button(800, 825, 300, `Booth mode: ${booth ? 'on' : 'off'}`, () => this.switchBooth(!booth), {
      name: 'booth mode', fill: booth ? COLOR.own : COLOR.button, hover: booth ? COLOR.ownHover : COLOR.buttonHover,
    });
    this.button(1082, 825, 234, 'Export CSV', () => this.exportCsv(played));
    this.button(1340, 825, 250, 'Clear today', () => this.ask(
      `Delete all runs of today (${today.length}), on every level?`, () => this.remove(today)));
  }

  private showQuestion({ text, onYes }: { text: string; onYes: () => void }): void {
    const middle = this.scale.width / 2;
    fitText(this.text(middle, 340, 46, text, '#ffffff', 0.5).setName('question'), WIDTH);
    this.text(middle, 410, 32, 'This cannot be undone.', '#ffe14a', 0.5);
    this.button(middle - 190, 540, 340, 'Cancel', () => this.answer(() => {}));
    this.button(middle + 190, 540, 340, 'Delete', () => this.answer(onYes), { fill: 0x8c2430, hover: 0xb03040 });
  }

  private addRow(run: Run, y: number): void {
    const { nick, createdAt } = run;
    fitText(this.text(LEFT, y, 28, nick), 380);
    this.text(LEFT + 400, y, 28, describeResult(run, getMap(run.mapId).guards.length));
    this.text(LEFT + 1000, y, 24, new Date(createdAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }), '#c4cbdb');
    this.button(LEFT + WIDTH - 60, y, 120, 'Delete', () => this.ask(`Delete the run of ${nick}?`, () => this.remove([run])), {
      name: `delete ${run.id}`, size: 24,
    }, 42);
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
    this.notice = kept ? `Free Play opens with ${getMap(this.mapId).name}` : NOT_KEPT;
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

  private button(
    x: number, y: number, width: number, text: string, onClick: () => void, options: ButtonOptions = {}, height = 66,
  ): void {
    this.content.push(new Button(this, x, y, width, height, text, onClick, { size: 32, ready: this.lock.isOpen, ...options }));
  }
}
