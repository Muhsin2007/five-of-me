import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { hintFor } from '../board/hints';
import { winsToBeat } from '../board/ranking';
import { describeRound } from '../board/text';
import { almost } from '../goals/almost';
import { describeDuel, ownBest } from '../goals/race';
import { getMap, levelTitle } from '../maps';
import { progress } from '../progress';
import { Menu } from '../render/Menu';
import { TEXT } from '../render/palette';
import { line, openScreen, showHeadline } from '../render/screen';
import { drawTeam } from '../render/team';
import { ClickLock } from './ClickLock';
import { leaveTo, onRestartKey, open, playAgain, startRun, type FinishedData } from './navigation';

/** After a lost run: why it ended, how far the best round got, and what was missing or one hint for the next try. */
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
    line(this, 395, almost(record, guards) ?? hintFor(record, guards, sites.length)).setName('hint');
    if (finished.friend) line(this, 437, describeDuel(record, finished.friend), TEXT).setName('duel');

    // Leaving here means the same as leaving the results: the run counts under the default nick.
    const leave = (go: () => void) => () => { finished.save(); go(); };
    const again = leave(() => playAgain(this, mapId));
    onRestartKey(this, again);
    const runs = this.board.runs(mapId);
    const menu = new Menu(this);
    menu.list(this, [
      { text: 'Play again', onClick: again },
      ...(ownBest(progress.current, mapId, runs)
        ? [{ text: 'Race my best', onClick: leave(() => startRun(this, mapId, 'own')) }] : []),
      ...(winsToBeat(runs).length > 0
        ? [{ text: 'Beat the champion', onClick: leave(() => startRun(this, mapId, 'champion')) }] : []),
      { text: 'Continue', note: 'Place and name', onClick: () => open(this, { key: 'results', data: { finished } satisfies FinishedData }) },
      { text: 'Main menu', onClick: leave(() => leaveTo(this, 'menu')) },
    ], { y: 511, ready });
    menu.selectFirst();
  }
}
