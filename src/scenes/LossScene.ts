import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { hintFor } from '../board/hints';
import { winsToBeat } from '../board/ranking';
import { describeRound } from '../board/text';
import { getMap, levelTitle } from '../maps';
import { Menu } from '../render/Menu';
import { TEXT } from '../render/palette';
import { line, openScreen, showHeadline } from '../render/screen';
import { drawTeam } from '../render/team';
import { ClickLock } from './ClickLock';
import { beatChampion, leaveTo, open, startRun, type FinishedData } from './navigation';

/** After a lost run: why it ended, how far the best round got, and one hint for the next try. */
export class LossScene extends Phaser.Scene {
  constructor(private readonly board: Board) {
    super('loss');
  }

  create({ finished }: FinishedData): void {
    const { isOpen: ready } = new ClickLock(this);
    const { mapId } = finished;
    const record = finished.record!;
    const { guards: { length: guards }, sites } = getMap(mapId);

    openScreen(this);
    drawTeam(this, record.members);
    showHeadline(this, levelTitle(mapId), finished.reason);
    line(this, 340, `Best round: ${describeRound(record, guards)}`, TEXT, 46).setName('best');
    line(this, 395, hintFor(record, guards, sites.length)).setName('hint');

    // Leaving here means the same as leaving the results: the run counts under the default nick.
    const leave = (go: () => void) => () => { finished.save(); go(); };
    const menu = new Menu(this);
    menu.list(this, [
      { text: 'Play again', onClick: leave(() => startRun(this, mapId)) },
      ...(winsToBeat(this.board.runs(mapId)).length > 0
        ? [{ text: 'Beat the champion', onClick: leave(() => beatChampion(this, mapId)) }] : []),
      { text: 'Continue', note: 'Place and name', onClick: () => open(this, { key: 'results', data: { finished } satisfies FinishedData }) },
      { text: 'Main menu', onClick: leave(() => leaveTo(this, 'menu')) },
    ], { y: 511, ready });
    menu.selectFirst();
  }
}
