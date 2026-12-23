import { describe, expect, it } from 'vitest';
import {
  SETTINGS_KEY, defaultSettings, loadSettings, repairSettings, saveSettings, type Settings, type SettingsStorage,
} from '../src/settings/settings';

const CUSTOM: Settings = { music: 0.15, effects: 1, muted: true, screenShake: false };

/** A storage in memory, optionally with something in it. */
function memory(stored?: string): SettingsStorage & { readonly items: Map<string, string> } {
  const items = new Map<string, string>(stored === undefined ? [] : [[SETTINGS_KEY, stored]]);
  return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value); } };
}

const broken: SettingsStorage = {
  getItem: () => { throw new Error('Access denied'); },
  setItem: () => { throw new Error('Quota exceeded'); },
};

describe('the defaults', () => {
  it('shake the screen unless the system asks for less motion', () => {
    expect(defaultSettings(false)).toEqual({ music: 0.5, effects: 0.8, muted: false, screenShake: true });
    expect(defaultSettings(true)).toEqual({ music: 0.5, effects: 0.8, muted: false, screenShake: false });
  });
});

describe('repairing', () => {
  it('keeps valid settings, including the ends of the range', () => {
    expect(repairSettings(CUSTOM, false)).toEqual(CUSTOM);
    expect(repairSettings({ ...CUSTOM, music: 0, screenShake: true }, true)).toEqual({ ...CUSTOM, music: 0, screenShake: true });
  });

  it('clamps volumes outside the range', () => {
    expect(repairSettings({ ...CUSTOM, music: -3, effects: 80 }, false)).toEqual({ ...CUSTOM, music: 0, effects: 1 });
  });

  it.each([NaN, Infinity, -Infinity, '0.3', null, undefined, true, [], {}])('replaces the volume %s by its default', (bad) => {
    expect(repairSettings({ ...CUSTOM, music: bad }, false)).toEqual({ ...CUSTOM, music: 0.5 });
    expect(repairSettings({ ...CUSTOM, effects: bad }, false)).toEqual({ ...CUSTOM, effects: 0.8 });
  });

  it.each([0, 1, 'false', null, undefined, {}])('replaces the switch %s by its default', (bad) => {
    expect(repairSettings({ ...CUSTOM, muted: bad }, false)).toEqual({ ...CUSTOM, muted: false });
    expect(repairSettings({ ...CUSTOM, screenShake: bad }, false)).toEqual({ ...CUSTOM, screenShake: true });
    expect(repairSettings({ ...CUSTOM, screenShake: bad }, true)).toEqual({ ...CUSTOM, screenShake: false });
  });

  it.each([null, undefined, 5, 'text', true, []])('turns %s into the defaults', (value) => {
    expect(repairSettings(value, true)).toEqual(defaultSettings(true));
  });

  it('drops unknown fields and leaves its input alone', () => {
    const input = Object.freeze({ ...CUSTOM, music: 7, volume: 3 });
    expect(repairSettings(input, false)).toEqual({ ...CUSTOM, music: 1 });
    expect(input).toEqual({ ...CUSTOM, music: 7, volume: 3 });
  });
});

describe('loading', () => {
  it.each([
    ['no storage', null], ['an empty storage', memory()], ['invalid JSON', memory('{"music":')], ['null', memory('null')],
    ['a number', memory('12')], ['a list', memory('[1, 2]')], ['a storage that throws', broken],
  ])('gives the defaults for %s', (_name, storage) => {
    expect(loadSettings(storage, false)).toEqual(defaultSettings(false));
    expect(loadSettings(storage, true)).toEqual(defaultSettings(true));
  });

  it('keeps the valid part of a damaged entry', () => {
    expect(loadSettings(memory('{"music":0.2,"effects":"loud","muted":true}'), true))
      .toEqual({ music: 0.2, effects: 0.8, muted: true, screenShake: false });
  });
});

describe('saving', () => {
  it('can be loaded again', () => {
    const storage = memory();
    expect(saveSettings(storage, CUSTOM)).toBe(true);
    expect([...storage.items.keys()]).toEqual([SETTINGS_KEY]);
    // What was chosen counts more than what the system asks for.
    expect(loadSettings(storage, false)).toEqual(CUSTOM);
    expect(saveSettings(storage, { ...CUSTOM, screenShake: true })).toBe(true);
    expect(loadSettings(storage, true).screenShake).toBe(true);
  });

  it('stores repaired values and does not change its input', () => {
    const storage = memory();
    const input = Object.freeze({ ...CUSTOM, music: 9, effects: NaN });
    expect(saveSettings(storage, input)).toBe(true);
    expect(JSON.parse(storage.items.get(SETTINGS_KEY)!)).toEqual({ ...CUSTOM, music: 1, effects: 0.8 });
    expect(input.music).toBe(9);
  });

  it('says so when it is impossible', () => {
    expect(saveSettings(null, CUSTOM)).toBe(false);
    expect(saveSettings(broken, CUSTOM)).toBe(false);
  });
});
