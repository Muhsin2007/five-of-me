import Phaser from 'phaser';
import { audio } from '../audio';
import { SIM } from '../config';
import { Menu } from '../render/Menu';
import { TEXT } from '../render/palette';
import { heading, line, openScreen } from '../render/screen';
import { drawTeam } from '../render/team';
import { ClickLock } from './ClickLock';
import { leaveTo, openLevels } from './navigation';

/** After the last level of the Challenge: the whole team, once more. */
export class EndingScene extends Phaser.Scene {
  constructor() {
    super('ending');
  }

  create(): void {
    const { isOpen: ready } = new ClickLock(this);
    openScreen(this);
    drawTeam(this, SIM.maxMembers);
    heading(this, 'All nine levels won', 218).setName('title');
    line(this, 340, 'Every level stays open.', TEXT, 46);
    const menu = new Menu(this);
    menu.list(this, [
      { text: 'Levels', onClick: () => openLevels(this) },
      { text: 'Main menu', onClick: () => leaveTo(this, 'menu') },
    ], { y: 511, ready });
    menu.selectFirst();
    audio.play('win');
  }
}
