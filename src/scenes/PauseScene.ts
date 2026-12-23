import Phaser from 'phaser';
import { Button } from '../render/Button';
import { label } from '../render/label';
import { COLOR } from '../render/palette';
import { ClickLock } from './ClickLock';
import { leaveTo, open, playScene, type SettingsData } from './navigation';

/** The menu over a paused run. Only Resume and Settings keep the run. */
export class PauseScene extends Phaser.Scene {
  constructor() {
    super('pause');
  }

  create(): void {
    const { width, height } = this.scale;
    const middle = width / 2;
    const play = playScene(this);
    const { isOpen: ready } = new ClickLock(this);
    this.add.rectangle(middle, height / 2, width, height, COLOR.shade, 0.7);
    label(this, middle, 170, 84, 'PAUSED');

    const entries = [
      { text: 'Resume', onClick: () => play.resumeRun() },
      { text: 'Restart run', onClick: () => { this.scene.stop(); play.restartRun(); } },
      { text: 'Settings', onClick: () => open(this, { key: 'settings', data: { back: 'pause' } satisfies SettingsData }) },
      { text: 'Levels', onClick: () => leaveTo(this, 'levels') },
      { text: 'Main menu', onClick: () => leaveTo(this, 'menu') },
    ];
    entries.forEach(({ text, onClick }, i) => {
      new Button(this, middle, 310 + i * 100, 420, 82, text, onClick,
        i === 0 ? { fill: COLOR.own, hover: COLOR.ownHover, ready } : { ready });
    });
  }
}
