import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { placeAmong, rivalsOf } from '../board/ranking';
import { describePlace, describeRound, seconds } from '../board/text';
import type { Run } from '../board/types';
import { isBoothMode } from '../booth/boothMode';
import { loadLastNick } from '../booth/lastNick';
import { describeDuel, ownBest } from '../goals/race';
import { nextStar, starsOf } from '../goals/stars';
import { nearestTarget } from '../goals/target';
import { TITLES } from '../goals/titles';
import { getMap, levelTitle } from '../maps';
import { progress } from '../progress';
import { levelAfter } from '../progress/progress';
import { Menu, type Row } from '../render/Menu';
import { SECONDARY, TEXT } from '../render/palette';
import { heading, line, openScreen, showHeadline } from '../render/screen';
import { Stars } from '../render/Stars';
import { drawTeam } from '../render/team';
import { ClickLock } from './ClickLock';
import type { FinishedRun } from './FinishedRun';
import { isLevelWon, leaveTo, nextLevel, onRestartKey, open, playAgain, startRun, type BoardData, type FinishedData } from './navigation';

/** From one line below the headline to the next, and from one row to the next. */
const LINE = 38;
const ROWS = { y: 522, step: 52, size: 40 } as const;

/** The end of a run: the result, what it was worth and what to do next. The nick is one of the choices. */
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
    this.message = line(this, 874, '', TEXT, 28).setName('message');

    const { isOpen: ready } = new ClickLock(this);
    const menu = new Menu(this);
    const last = { text: 'Main menu', onClick: this.leave(() => leaveTo(this, 'menu')) };
    const again = { text: 'Play again', onClick: this.leave(() => playAgain(this, mapId)) };
    onRestartKey(this, again.onClick);
    const own = record && ownBest(progress.current, mapId, [...this.board.runs(mapId), record]);
    const rows: Row[] = record ? [
      ...(isLevelWon(this, finished) ? [{
        text: 'Next level', note: levelAfter(mapId)?.name, onClick: this.leave(() => nextLevel(this, mapId)),
      }] : []),
      again,
      ...(own ? [{ text: 'Race my best', onClick: this.leave(() => startRun(this, mapId, 'own')) }] : []),
      // Visitors do not own the computer of a booth, so there is nothing to copy or to save.
      ...(record.won && !isBoothMode() ? [{ text: 'Challenge a friend', onClick: () => open(this, { key: 'share', data: { finished } satisfies FinishedData }) }] : []),
      // It may already have one from the screen for a friend.
      ...(finished.nick === null ? [{ text: 'Save my name', note: loadLastNick(), onClick: () => open(this, { key: 'nick', data: { finished } satisfies FinishedData }) }] : []),
      { text: 'Leaderboard', onClick: () => this.openBoard() },
      last,
    ] : [
      again,
      { text: 'Leaderboard', onClick: () => open(this, { key: 'board', data: { mapId, ownId: null } satisfies BoardData }) },
      last,
    ];
    menu.list(this, rows, { ...ROWS, ready });
    menu.selectFirst();
  }

  private showResult(run: Run): void {
    drawTeam(this, run.members);
    const headline = run.won ? seconds(run.timeTicks) : this.finished.reason;
    showHeadline(this, levelTitle(run.mapId), headline).setName('result');
    const below = run.won ? `Won with ${run.members} of me` : `Best round: ${describeRound(run, getMap(run.mapId).guards.length)}`;
    const team = line(this, 340, below, TEXT, 50).setName('team');
    if (run.won) this.showStars(run, team.x + team.width + 30);

    const { friend, newTitle } = this.finished;
    const rivals = rivalsOf(run, this.board.runs(run.mapId));
    const place = describePlace(placeAmong(run, rivals), run.day !== undefined);
    const target = nearestTarget(run, rivals, ownBest(progress.current, run.mapId, rivals)?.id);
    const title = TITLES.find(({ id }) => id === newTitle);
    const lines = [
      ...(friend ? [{ name: 'duel', text: describeDuel(run, friend), color: TEXT }] : []),
      { name: 'place', text: target ? `${place}. ${target}` : place, color: SECONDARY },
      ...(title ? [{ name: 'title', text: `New title: ${title.name}`, color: SECONDARY }] : []),
    ];
    lines.forEach(({ name, text, color }, i) => line(this, 395 + i * LINE, text, color, 30).setName(name));
  }

  /** Those of the level, which its best result has earned. */
  private showStars(run: Run, x: number): void {
    const best = progress.current.best[run.mapId] ?? run;
    new Stars(this, x, 341, starsOf(best), 17);
    const next = nextStar(best);
    if (next) line(this, 344, next, SECONDARY, 28, x + 3 * Stars.step(17) + 16).setName('next star');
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
