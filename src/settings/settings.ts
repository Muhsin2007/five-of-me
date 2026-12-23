/** What a visitor can change. Fullscreen is not kept: a browser only allows it after a click. */
export interface Settings {
  /** 0 to 1. */
  readonly music: number;
  /** 0 to 1. */
  readonly effects: number;
  readonly muted: boolean;
  readonly screenShake: boolean;
}

/** The part of localStorage that is needed. */
export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SETTINGS_KEY = 'five-of-me.settings';

/** `reducedMotion`: the system asks for less movement on the screen. */
export function defaultSettings(reducedMotion: boolean): Settings {
  return { music: 0.5, effects: 0.8, muted: false, screenShake: !reducedMotion };
}

/** Keeps every valid field and replaces the others by their defaults. */
export function repairSettings(value: unknown, reducedMotion: boolean): Settings {
  const defaults = defaultSettings(reducedMotion);
  if (typeof value !== 'object' || value === null) return defaults;
  const { music, effects, muted, screenShake } = value as Partial<Record<keyof Settings, unknown>>;
  return {
    music: volume(music, defaults.music),
    effects: volume(effects, defaults.effects),
    muted: typeof muted === 'boolean' ? muted : defaults.muted,
    screenShake: typeof screenShake === 'boolean' ? screenShake : defaults.screenShake,
  };
}

/** Never throws. Whatever cannot be read becomes the defaults. */
export function loadSettings(storage: SettingsStorage | null, reducedMotion: boolean): Settings {
  try {
    return repairSettings(JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null'), reducedMotion);
  } catch {
    return defaultSettings(reducedMotion);
  }
}

/** Never throws. Returns false if the settings could not be kept. */
export function saveSettings(storage: SettingsStorage | null, settings: Settings): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(repairSettings(settings, false)));
    return true;
  } catch {
    return false;
  }
}

function volume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : fallback;
}
