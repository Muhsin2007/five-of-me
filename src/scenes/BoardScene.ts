import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { boardRows, playedAsDaily, playedOn, winsToBeat, type Row } from '../board/ranking';
import { describeResult } from '../board/text';
import type { Run } from '../board/types';
import { dayOf, levelOfDay } from '../goals/day';
import { MAPS, getMap, levelTitle } from '../maps';
import { Button, PAD, type ButtonOptions } from '../render/Button';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { Menu } from '../render/Menu';
import { LEFT, RIGHT, SECONDARY, TEXT } from '../render/palette';
import { heading, line, openScreen } from '../render/screen';
import { ClickLock } from './ClickLock';
import { leaveTo, nextLevel, open, playAgain, startDaily, startRun, type BoardData, type ReplayData, type Tab } from './navigation';

const TABS: readonly { tab: Tab; text: string }[] = [
  { tab: 'daily', text: "Today's level" },
  { tab: 'today', text: 'Today' },
  { tab: 'all', text: 'All time' },
];
const TABS_Y = 172;
const FIRST_ROW = 238;
const ROW_STEP = 47;
const ROW_WIDTH = RIGHT - LEFT + 2 * PAD;
const NICK_WIDTH = 560;
const ACTIONS_Y = 842;
/** Between two words of the bottom row. */
const GAP = 24;

/** The leaderboard of one level at a time. A click on a row plays that run. */
export class BoardScene extends Phaser.Scene {
  private view!: BoardData;
  /** The tab the player asked for, or null while the board chooses. */
  private tab: Tab | null = null;
  /** The run that was just played, while its map is shown. */
  private own: Run | undefined;
  private lock!: ClickLock;
  private menu!: Menu;
  /** The board's revision on screen. */
  private shown = 0;
  /** Everything that depends on the map and the tab. Replaced as a whole. */
  private content: { destroy(): void }[] = [];
  private level!: Phaser.GameObjects.Text;
  private notice!: Phaser.GameObjects.Text;

  constructor(private readonly board: Board) {
    super('board');
  }

  create(data: BoardData): void {
    this.view = data;
    this.tab = data.tab ?? null;
    this.lock = new ClickLock(this);
    this.menu = new Menu(this);
    this.content = [];
    openScreen(this);
    const title = heading(this, 'Leaderboard', 78);
    this.level = line(this, 92, '', SECONDARY, 32, LEFT + title.width + 30).setName('level');
    this.notice = line(this, 788, 'Storage is unavailable: scores are lost when this page closes', TEXT, 28)
      .setName('notice').setVisible(false);
    this.showMap(data.mapId);
  }

  override update(): void {
    this.notice.setVisible(!this.board.persistent);
    // Stored runs may arrive while the board is open, for example right after loading.
    if (this.shown !== this.board.revision) this.show();
  }

  private showMap(mapId: string): void {
    this.view = { ...this.view, mapId };
    const { ownId } = this.view;
    this.own = ownId === null ? undefined : this.board.runs(mapId).find((run) => run.id === ownId);
    this.level.setText(levelTitle(mapId));
    this.show();
  }

  private show(): void {
    this.shown = this.board.revision;
    const all = this.board.runs(this.view.mapId);
    // The own run stays in view even if midnight has passed since it ended.
    const now = this.own?.createdAt ?? Date.now();
    const day = this.own?.day ?? dayOf(now);
    const lists: Record<Tab, Run[]> = { daily: playedAsDaily(all, day), today: playedOn(all, now), all: [...all] };
    const isDaily = levelOfDay(day).id === this.view.mapId;
    const tabs = TABS.filter(({ tab }) => tab !== 'daily' || isDaily);
    const asked = this.tab === 'daily' && !isDaily ? null : this.tab;
    const tab = asked ?? (this.own?.day ? 'daily' : lists.today.length > 0 ? 'today' : 'all');
    const selected = this.menu.selected?.name;
    this.menu.clear();
    this.content.forEach((item) => item.destroy());
    this.content = [];

    const [first] = this.showActions(all, tab);
    MAPS.forEach(({ id, name }, i) => {
      this.button(LEFT + i * 60, TABS_Y, `${i + 1}`, () => this.showMap(id), { name }).setQuiet(id !== this.view.mapId);
    });
    let right = RIGHT;
    for (const { tab: other, text } of [...tabs].reverse()) {
      const button = this.button(right, TABS_Y, text, () => this.choose(other), { align: 'right' }).setQuiet(other !== tab);
      right = 2 * button.middle.x - button.right - GAP;
    }

    const { top, own } = boardRows(lists[tab], this.view.ownId);
    top.forEach((row, i) => this.addRow(row, FIRST_ROW + i * ROW_STEP));
    if (own) this.addRow(own, FIRST_ROW + top.length * ROW_STEP + 12);
    if (top.length === 0) this.content.push(line(this, FIRST_ROW + 20, 'No runs yet today.', SECONDARY, 46));
    this.menu.selectNamed(selected ?? first!.name);
  }

  /** The words at the bottom, the most likely one first. */
  private showActions(all: readonly Run[], tab: Tab): Button[] {
    const { own, view: { mapId, wonLevel } } = this;
    const play = own ? { text: 'Play again', onClick: () => playAgain(this, mapId) } : {
      text: 'Play', onClick: () => (tab === 'daily' ? startDaily(this) : startRun(this, mapId)),
    };
    const actions = [
      ...(own && wonLevel ? [{ text: 'Next level', onClick: () => nextLevel(this, mapId) }] : []),
      play,
      ...(winsToBeat(all).length > 0 ? [{ text: 'Beat the champion', onClick: () => startRun(this, mapId, 'champion') }] : []),
      ...(own ? [{ text: 'Watch replay', onClick: () => this.watch(own) }] : []),
      { text: 'Main menu', onClick: () => leaveTo(this, 'menu') },
    ];
    let x: number = LEFT;
    return actions.map(({ text, onClick }) => {
      const button = this.button(x, ACTIONS_Y, text, onClick, { size: 42, height: 62 });
      x = button.right + GAP + PAD;
      return button;
    });
  }

  private button(x: number, y: number, text: string, onClick: () => void, options: ButtonOptions = {}): Button {
    const button = this.menu.add(new Button(this, x, y, text, onClick, {
      size: 36, height: 52, ready: this.lock.isOpen, ...options,
    }));
    this.content.push(button);
    return button;
  }

  private choose(tab: Tab): void {
    this.tab = tab;
    this.show();
  }

  private addRow({ run, place }: Row, y: number): void {
    const row = this.button(LEFT, y, '', () => this.watch(run), {
      name: `row ${run.nick}`, width: ROW_WIDTH, height: ROW_STEP - 3, marked: run.id === this.view.ownId,
    });
    const text = (x: number, content: string, color = TEXT, originX = 0): Phaser.GameObjects.Text => {
      const item = label(this, x, y, 30, content, color, originX);
      row.attach(item);
      return item;
    };
    if (place !== null) text(LEFT, `${place}`, SECONDARY);
    fitText(text(LEFT + 70, run.nick), NICK_WIDTH);
    text(LEFT + 680, describeResult(run, getMap(run.mapId).guards.length));
    if (run.source === 'demo') text(RIGHT, 'Demo', SECONDARY, 1);
  }

  private watch(run: Run): void {
    const back: BoardData = { ...this.view, tab: this.tab ?? undefined };
    const data: ReplayData = { run, next: { key: 'board', data: back }, caption: run.nick };
    open(this, { key: 'replay', data });
  }
}
