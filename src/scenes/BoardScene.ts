import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { boardRows, playedOn, type Row } from '../board/ranking';
import { describeResult } from '../board/text';
import type { Run } from '../board/types';
import { MAPS, getMap } from '../maps';
import { Button } from '../render/Button';
import { fitText } from '../render/fit';
import { label } from '../render/label';
import { COLOR } from '../render/palette';
import { ClickLock } from './ClickLock';
import type { BoardData, ReplayData, Tab } from './navigation';
import type { PlayScene } from './PlayScene';

const TABS: readonly { tab: Tab; text: string }[] = [
  { tab: 'today', text: 'Today' },
  { tab: 'all', text: 'All time' },
];
const FIRST_ROW = 205;
const ROW_STEP = 50;
const ROW_WIDTH = 1420;
const NICK_WIDTH = 510;

/** The leaderboard of one map at a time. A click on a row plays that run. */
export class BoardScene extends Phaser.Scene {
  private view!: BoardData;
  /** The tab the player asked for, or null while the board chooses. */
  private tab: Tab | null = null;
  /** The run that was just played, while its map is shown. */
  private own: Run | undefined;
  private lock!: ClickLock;
  /** The board's revision on screen. */
  private shown = 0;
  /** Everything that depends on the map and the tab. Replaced as a whole. */
  private content: { destroy(): void }[] = [];
  /** The buttons at the bottom. They depend on the map only. */
  private actions: Button[] = [];
  private title!: Phaser.GameObjects.Text;
  private notice!: Phaser.GameObjects.Text;

  constructor(private readonly board: Board) {
    super('board');
  }

  create(data: BoardData): void {
    this.view = data;
    this.tab = data.tab ?? null;
    this.lock = new ClickLock(this);
    this.content = [];
    this.actions = [];
    const { width, height } = this.scale;
    const middle = width / 2;
    this.add.rectangle(middle, height / 2, width, height, COLOR.shade, 0.9);
    this.title = label(this, middle, 52, 56, '');
    this.notice = label(this, middle, 772, 26, 'Storage is unavailable: scores are lost when this page closes', '#ffe14a')
      .setName('notice').setVisible(false);

    this.showMap(data.mapId);
  }

  private showMap(mapId: string): void {
    this.view = { ...this.view, mapId };
    const { ownId } = this.view;
    const own = this.own = ownId === null ? undefined : this.board.runs(mapId).find((run) => run.id === ownId);
    this.title.setText(`LEADERBOARD - ${getMap(mapId).name}`);

    this.actions.forEach((button) => button.destroy());
    const middle = this.scale.width / 2;
    const ready = this.lock.isOpen;
    this.actions = [
      new Button(this, own ? middle + 190 : middle, 835, 340, 84, own ? 'Play again' : 'Play', () => this.play(), {
        fill: COLOR.own, hover: COLOR.ownHover, ready,
      }),
    ];
    if (own) this.actions.push(new Button(this, middle - 190, 835, 340, 84, 'Watch replay', () => this.watch(own), { ready }));
    this.show();
  }

  override update(): void {
    this.notice.setVisible(!this.board.persistent);
    // Stored runs may arrive while the board is open, for example right after loading.
    if (this.shown !== this.board.revision) this.show();
  }

  private show(): void {
    this.shown = this.board.revision;
    const all = this.board.runs(this.view.mapId);
    // The own run stays in view even if midnight has passed since it ended.
    const today = playedOn(all, this.own?.createdAt ?? Date.now());
    const tab = this.tab ?? (today.length > 0 ? 'today' : 'all');
    this.content.forEach((item) => item.destroy());
    this.content = [];

    const left = (this.scale.width - ROW_WIDTH) / 2;
    MAPS.forEach(({ id, name }, i) => {
      this.addTab(left + 130 + i * 270, 260, name, id === this.view.mapId, () => this.showMap(id));
    });
    TABS.forEach(({ tab: other, text }, i) => {
      this.addTab(left + ROW_WIDTH - 310 + i * 210, 200, text, other === tab, () => this.choose(other));
    });

    const { top, own } = boardRows(tab === 'today' ? today : all, this.view.ownId);
    top.forEach((row, i) => this.addRow(row, FIRST_ROW + i * ROW_STEP));
    if (own) this.addRow(own, FIRST_ROW + top.length * ROW_STEP + 16);
    if (top.length === 0) {
      const text = 'No runs yet today. Be the first!';
      this.content.push(label(this, this.scale.width / 2, 400, 44, text, '#c4cbdb'));
    }
  }

  private addTab(x: number, width: number, text: string, chosen: boolean, onClick: () => void): void {
    this.content.push(new Button(this, x, 128, width, 60, text, onClick, {
      size: 32, ready: this.lock.isOpen, fill: chosen ? COLOR.buttonHover : COLOR.row,
    }));
  }

  private choose(tab: Tab): void {
    this.tab = tab;
    this.show();
  }

  private addRow({ run, place }: Row, y: number): void {
    const middle = this.scale.width / 2;
    const left = middle - ROW_WIDTH / 2;
    const mine = run.id === this.view.ownId;
    const text = (x: number, content: string, color?: string): Phaser.GameObjects.Text => {
      const item = label(this, x, y, 31, content, color, 0).setDepth(22);
      this.content.push(item);
      return item;
    };
    this.content.push(new Button(this, middle, y, ROW_WIDTH, ROW_STEP - 5, '', () => this.watch(run), {
      name: `row ${run.nick}`,
      ready: this.lock.isOpen,
      fill: mine ? COLOR.own : COLOR.row,
      hover: mine ? COLOR.ownHover : COLOR.buttonHover,
    }));
    if (place !== null) text(left + 24, `#${place}`);
    fitText(text(left + 130, run.nick), NICK_WIDTH);
    text(left + 670, describeResult(run, getMap(run.mapId).guards.length));
    if (run.source === 'demo') text(left + 1240, 'DEMO', '#ffe14a');
    const arrow = this.add.triangle(left + ROW_WIDTH - 40, y, 0, 0, 0, 24, 20, 12, 0xc4cbdb).setDepth(22);
    this.content.push(arrow);
  }

  private watch(run: Run): void {
    const data: ReplayData = { run, back: { ...this.view, tab: this.tab ?? undefined } };
    this.scene.start('replay', data);
  }

  private play(): void {
    this.scene.stop();
    (this.scene.get('play') as PlayScene).startRun(this.view.mapId);
  }
}
