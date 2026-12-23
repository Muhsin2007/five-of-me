import Phaser from 'phaser';
import { audio } from '../audio';
import { Button } from '../render/Button';
import { label } from '../render/label';
import { COLOR } from '../render/palette';
import { shake } from '../render/shake';
import { Slider } from '../render/Slider';
import { settings } from '../settings';
import { ClickLock } from './ClickLock';
import { open, type SettingsData } from './navigation';

/** Opened from the main menu and from the pause menu, and returns to where it was opened. */
export class SettingsScene extends Phaser.Scene {
  private music!: Slider;
  private effects!: Slider;
  private mute!: Button;
  private shaking!: Button;
  private fullscreen!: Button;
  private notice!: Phaser.GameObjects.Text;

  constructor() {
    super('settings');
  }

  create({ back }: SettingsData): void {
    const { width, height } = this.scale;
    const middle = width / 2;
    const { isOpen: ready } = new ClickLock(this);
    // Larger than the screen, so that no gap opens at the edges while it shakes.
    this.add.rectangle(middle, height / 2, width + 100, height + 100, COLOR.shade, 0.92);
    label(this, middle, 130, 72, 'SETTINGS');

    const { current } = settings;
    this.music = new Slider(this, middle, 270, 'Music', {
      ready, value: current.music, onChange: (music) => settings.change({ music }), onRelease: () => {},
    });
    this.effects = new Slider(this, middle, 370, 'Effects', {
      ready, value: current.effects,
      onChange: (effects) => settings.change({ effects }),
      // Lets the player hear the new volume.
      onRelease: () => audio.play('shot'),
    });

    const button = (x: number, y: number, name: string, onClick: () => void): Button =>
      new Button(this, middle + x, y, 420, 84, name, onClick, { name, ready, size: 36 });
    this.mute = button(-450, 510, 'Mute', () => settings.change({ muted: !settings.current.muted }));
    this.shaking = button(0, 510, 'Screen shake', () => {
      settings.change({ screenShake: !settings.current.screenShake });
      if (settings.current.screenShake) shake(this);
    });
    this.fullscreen = button(450, 510, 'Fullscreen', toggleFullscreen);
    button(-225, 690, 'Reset to defaults', () => {
      settings.reset();
      this.music.set(settings.current.music);
      this.effects.set(settings.current.effects);
    });
    const leave = (): void => open(this, { key: back });
    new Button(this, middle + 225, 690, 420, 84, 'Back', leave, { ready, fill: COLOR.own, hover: COLOR.ownHover });
    this.input.keyboard?.on('keydown-ESC', leave);
    this.notice = label(this, middle, 800, 26, 'Storage is unavailable: settings are lost when this page closes', '#ffe14a')
      .setName('notice');
    this.update();
  }

  /** Fullscreen can also end without a click here, for example with Esc. */
  override update(): void {
    const { muted, screenShake } = settings.current;
    this.mute.setText(`Mute: ${onOff(muted)}`);
    this.shaking.setText(`Screen shake: ${onOff(screenShake)}`);
    this.fullscreen.setText(document.fullscreenEnabled ? `Fullscreen: ${onOff(document.fullscreenElement !== null)}` : 'No fullscreen here');
    this.notice.setVisible(!settings.kept);
  }
}

function onOff(on: boolean): string {
  return on ? 'on' : 'off';
}

/** The whole page, so that everything on it stays visible. */
function toggleFullscreen(): void {
  if (!document.fullscreenEnabled) return;
  const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  done.catch((error: unknown) => console.warn('The browser refused to change to or from fullscreen.', error));
}
