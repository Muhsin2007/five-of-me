import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { placeAmong, playedOn } from '../board/ranking';
import { describePlace, describeRound, seconds } from '../board/text';
import type { Run } from '../board/types';
import { loadLastNick } from '../booth/lastNick';
import { getMap, levelTitle } from '../maps';
import { levelAfter } from '../progress/progress';
import { Menu, type Row } from '../render/Menu';
import { TEXT } from '../render/palette';
import { heading, line, openScreen, showHeadline } from '../render/screen';
import { drawTeam } from '../render/team';
import { ClickLock } from './ClickLock';
import type { FinishedRun } from './FinishedRun';
import { isLevelWon, leaveTo, nextLevel, open, startRun, type BoardData, type FinishedData } from './navigation';

/** The end of a run: the result, the place of today and what to do next. The nick is one of the choices. */
export class ResultsScene extends Phaser.Scene {
  private finished!: FinishedRun;
  private message!: Phaser.GameObjects.Text;

  constructor(private readonly board: Board) {
    super('results');
  }

  create({ finished }: FinishedData): void {
    this.finished = finished;
    openScreen(this);
    const { record, mapId } = finished;
    if (record) this.showResult(record);
    else this.showRejected();
    this.message = line(this, 860, '', TEXT, 28).setName('message');

    const { isOpen: ready } = new ClickLock(this);
    const menu = new Menu(this);
    const last = { text: 'Main menu', onClick: this.leave(() => leaveTo(this, 'menu')) };
    const again = { text: 'Play again', onClick: this.leave(() => startRun(this, mapId)) };
    const rows: Row[] = record ? [
      ...(isLevelWon(this, finished) ? [{
        text: 'Next level', note: levelAfter(mapId)?.name, onClick: this.leave(() => nextLevel(this, mapId)),
      }] : []),
      again,
      { text: 'Save my name', note: loadLastNick().slice(0, 12), onClick: () => open(this, { key: 'nick', data: { finished } satisfies FinishedData }) },
      { text: 'Leaderboard', onClick: () => this.openBoard() },
      last,
    ] : [
      again,
      { text: 'Leaderboard', onClick: () => open(this, { key: 'board', data: { mapId, ownId: null } satisfies BoardData }) },
      last,
    ];
    menu.list(this, rows, { y: 511, ready });
    menu.selectFirst();
  }

  private showResult(run: Run): void {
    drawTeam(this, run.members);
    const headline = run.won ? seconds(run.timeTicks) : this.finished.reason;
    showHeadline(this, levelTitle(run.mapId), headline).setName('result');
    const below = run.won ? `Won with ${run.members} of me` : `Best round: ${describeRound(run, getMap(run.mapId).guards.length)}`;
    line(this, 340, below, TEXT, 50).setName('team');
    const place = placeAmong(run, playedOn(this.board.runs(run.mapId), run.createdAt));
    line(this, 395, describePlace(place)).setName('place');
  }

  private showRejected(): void {
    heading(this, 'Not saved', 218);
    line(this, 340, this.finished.practice
      ? 'This was a practice run, so it was not saved.'
      : 'This run could not be verified, so it was not saved.').setName('message');
  }

  /** Whoever leaves without a name is on the leaderboard as YOU. */
  private leave(go: () => void): () => void {
    return () => { this.finished.save(); go(); };
  }

  private openBoard(): void {
    const saved = this.finished.save();
    // Only changed numbers can prevent it, and only a development build can change them.
    if (!saved) this.message.setText('Reset the tuning values first');
    else open(this, { key: 'board', data: boardOf(saved, isLevelWon(this, this.finished)) });
  }
}

/** The leaderboard with the run that has just been saved. */
export function boardOf({ mapId, id }: Run, wonLevel: boolean): BoardData {
  return { mapId, ownId: id, wonLevel };
}
