import Phaser from 'phaser';
import { audio } from '../audio';
import type { Button } from '../render/Button';
import { Menu } from '../render/Menu';
import { TEXT } from '../render/palette';
import { heading, line, openScreen } from '../render/screen';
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
    const { isOpen: ready } = new ClickLock(this);
    openScreen(this);
    heading(this, 'Settings');

    const { current } = settings;
    this.music = new Slider(this, 240, 'Music', {
      ready, value: current.music, onChange: (music) => settings.change({ music }), onRelease: () => {},
    });
    this.effects = new Slider(this, 320, 'Effects', {
      ready, value: current.effects,
      onChange: (effects) => settings.change({ effects }),
      // Lets the player hear the new volume.
      onRelease: () => audio.play('shot'),
    });

    const leave = (): void => open(this, { key: back });
    const menu = new Menu(this);
    const [mute, shaking, fullscreen] = menu.list(this, [
      { text: 'Mute', onClick: () => settings.change({ muted: !settings.current.muted }) },
      { text: 'Screen shake', onClick: () => {
        settings.change({ screenShake: !settings.current.screenShake });
        if (settings.current.screenShake) shake(this);
      } },
      { text: 'Fullscreen', onClick: toggleFullscreen },
      { text: 'Reset to defaults', onClick: () => {
        settings.reset();
        this.music.set(settings.current.music);
        this.effects.set(settings.current.effects);
      } },
      { text: 'Back', onClick: leave },
    ], { y: 430, ready });
    [this.mute, this.shaking, this.fullscreen] = [mute!, shaking!, fullscreen!];
    menu.selectFirst();
    this.input.keyboard?.on('keydown-ESC', leave);
    this.notice = line(this, 800, 'Storage is unavailable: settings are lost when this page closes', TEXT, 28).setName('notice');
    this.update();
  }

  /** Fullscreen can also end without a click here, for example with Esc. */
  override update(): void {
    const { muted, screenShake } = settings.current;
    this.mute.setNote(onOff(muted));
    this.shaking.setNote(onOff(screenShake));
    this.fullscreen.setNote(document.fullscreenEnabled ? onOff(document.fullscreenElement !== null) : 'Not possible here');
    if (this.fullscreen.isUsable !== document.fullscreenEnabled) this.fullscreen.setDisabled(!document.fullscreenEnabled);
    this.notice.setVisible(!settings.kept);
  }
}

function onOff(on: boolean): string {
  return on ? 'On' : 'Off';
}

/** The whole page, so that everything on it stays visible. */
function toggleFullscreen(): void {
  if (!document.fullscreenEnabled) return;
  const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  done.catch((error: unknown) => console.warn('The browser refused to change to or from fullscreen.', error));
}
