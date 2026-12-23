import { audio } from '../audio';
import { defaultSettings, loadSettings, saveSettings, type Settings, type SettingsStorage } from './settings';

/** The settings of this device. Every change is heard at once and kept. */
class DeviceSettings {
  current: Settings;
  /** False once a change could not be kept. It still counts until the page closes. */
  kept = true;

  constructor(private readonly storage: SettingsStorage | null, private readonly reducedMotion: boolean) {
    this.current = loadSettings(storage, reducedMotion);
    audio.setLevels(this.current);
  }

  change(changes: Partial<Settings>): void {
    this.current = { ...this.current, ...changes };
    audio.setLevels(this.current);
    this.kept = saveSettings(this.storage, this.current);
  }

  reset(): void {
    this.change(defaultSettings(this.reducedMotion));
  }
}

export const settings = new DeviceSettings(deviceStorage(), window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/** Even looking at localStorage can throw, for example when cookies are blocked. */
function deviceStorage(): SettingsStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
