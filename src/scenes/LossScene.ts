import Phaser from 'phaser';
import type { Board } from '../board/Board';
import { hintFor } from '../board/hints';
import { winsToBeat } from '../board/ranking';
import { SIM } from '../config';
import { getMap } from '../maps';
import { Button } from '../render/Button';
import { label } from '../render/label';
import { COLOR } from '../render/palette';
import { ClickLock } from './ClickLock';
import { beatChampion, leaveTo, open, startRun, type FinishedData } from './navigation';

/** After a lost run: how far the best round got, and one hint for the next try. */
export class LossScene extends Phaser.Scene {
  constructor(private readonly board: Board) {
    super('loss');
  }

  create({ finished }: FinishedData): void {
    const { width, height } = this.scale;
    const middle = width / 2;
    const { isOpen: ready } = new ClickLock(this);
    const { mapId } = finished;
    const record = finished.record!;
    const { guards: { length: guards }, sites } = getMap(mapId);
    const captured = Math.floor((100 * record.captureTicks) / SIM.captureTicks);

    this.add.rectangle(middle, height / 2, width, height, COLOR.shade, 0.8);
    label(this, middle, 190, 84, 'NOT THIS TIME');
    label(this, middle, 310, 46, `Your best round: ${record.kills} of ${guards} guards, ${captured}% captured`).setName('best');
    label(this, middle, 420, 38, hintFor(record, guards, sites.length), '#ffe14a').setName('hint');

    const button = (x: number, y: number, text: string, onClick: () => void, main = false): void => {
      new Button(this, middle + x, y, 360, 84, text, onClick,
        main ? { ready, fill: COLOR.own, hover: COLOR.ownHover } : { ready });
    };
    // Leaving here means the same as Skip on the next screen: the result counts under the default nick.
    const leave = (go: () => void) => () => { finished.save(); go(); };
    button(-200, 580, 'Play again', leave(() => startRun(this, mapId)), true);
    button(200, 580, 'Continue', () => open(this, { key: 'results', data: { finished } satisfies FinishedData }));
    if (winsToBeat(this.board.runs(mapId)).length > 0) {
      button(-200, 690, 'Beat the champion', leave(() => beatChampion(this, mapId)));
      button(200, 690, 'Main menu', leave(() => leaveTo(this, 'menu')));
    } else button(0, 690, 'Main menu', leave(() => leaveTo(this, 'menu')));
  }
}
