import Phaser from 'phaser';
import { Button } from '../render/Button';
import { label } from '../render/label';
import { MapPicker } from '../render/MapPicker';
import { COLOR } from '../render/palette';
import { ClickLock } from './ClickLock';
import { open, playScene, startRun } from './navigation';

/** Picks the map that Play starts. A click on the selected map starts it at once. */
export class MapsScene extends Phaser.Scene {
  constructor() {
    super('maps');
  }

  create(): void {
    const { width, height } = this.scale;
    const middle = width / 2;
    const play = playScene(this);
    const { isOpen: ready } = new ClickLock(this);
    this.add.rectangle(middle, height / 2, width, height, COLOR.shade);
    label(this, middle, 150, 72, 'PICK A MAP');

    const picker = new MapPicker(this, middle, 430, (id) => {
      if (!ready()) return;
      if (id === play.run.map.id) return startRun(this);
      play.select(id);
      picker.select(id);
    });
    picker.select(play.run.map.id);
    new Button(this, middle - 190, 730, 340, 84, 'Main menu', () => open(this, { key: 'menu' }), { ready });
    new Button(this, middle + 190, 730, 340, 84, 'Play', () => startRun(this), {
      fill: COLOR.own, hover: COLOR.ownHover, ready,
    });
  }
}
