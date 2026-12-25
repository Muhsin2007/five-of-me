import Phaser from 'phaser';
import { levelTitle } from '../maps';
import { Menu } from '../render/Menu';
import { heading, line, openScreen } from '../render/screen';
import { ClickLock } from './ClickLock';
import { leaveTo, open, playScene, type SettingsData } from './navigation';

/** The menu over a paused run. Only Resume and Settings keep the run. */
export class PauseScene extends Phaser.Scene {
  constructor() {
    super('pause');
  }

  create(): void {
    const play = playScene(this);
    const { isOpen: ready } = new ClickLock(this);
    openScreen(this);
    heading(this, 'Paused');
    line(this, 190, levelTitle(play.run.map.id));
    const menu = new Menu(this);
    menu.list(this, [
      { text: 'Resume', onClick: () => play.resumeRun() },
      { text: 'Restart run', onClick: () => { this.scene.stop(); play.restartRun(); } },
      { text: 'Settings', onClick: () => open(this, { key: 'settings', data: { back: 'pause' } satisfies SettingsData }) },
      { text: 'Levels', onClick: () => leaveTo(this, 'levels') },
      { text: 'Main menu', onClick: () => leaveTo(this, 'menu') },
    ], { y: 300, ready });
    menu.selectFirst();
  }
}
