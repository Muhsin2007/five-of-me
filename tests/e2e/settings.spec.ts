import { expect, test, type Page } from '@playwright/test';
import {
  clickButton, die, moveTo, open, phase, skipIntro, startByClick, texts, tick, waitForScenes, watchErrors,
} from './game';

const current = (page: Page): Promise<unknown> => page.evaluate(() => window.__fiveOfMe!.settings.current);
/** What the sound really uses. */
const levels = (page: Page): Promise<unknown> =>
  page.evaluate(() => (window.__fiveOfMe!.audio as unknown as { levels: unknown }).levels);

const DEFAULTS = { music: 0.5, effects: 0.8, muted: false, screenShake: true };

async function openSettings(page: Page): Promise<void> {
  await clickButton(page, 'Settings');
  await waitForScenes(page, ['play', 'settings']);
}

/** The visible texts, with every switch and its state in one, such as "Mute: off". */
async function shown(page: Page): Promise<string[]> {
  const all = await texts(page);
  return all.map((text, i) => (/^(on|off)$/i.test(all[i + 1] ?? '') ? `${text}: ${all[i + 1]!.toLowerCase()}` : text));
}

/** Collects from now on whether the picture has shaken. Read it with `shook`. */
async function watchShaking(page: Page): Promise<void> {
  await page.evaluate(() => {
    const own = window as unknown as { shook: boolean };
    own.shook = false;
    const look = (): void => {
      own.shook ||= window.__fiveOfMe!.shaking;
      requestAnimationFrame(look);
    };
    look();
  });
}
const shook = (page: Page): Promise<boolean> => page.evaluate(() => (window as unknown as { shook: boolean }).shook);

test('settings are changed with the mouse, count at once, and survive a reload', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await openSettings(page);
  expect(await current(page)).toEqual(DEFAULTS);
  expect(await shown(page)).toEqual(expect.arrayContaining(['50%', '80%', 'Mute: off', 'Screen shake: on', 'Fullscreen: off']));

  // Drag Music far beyond the left end, and Effects to a quarter.
  await moveTo(page, 800, 240);
  await page.mouse.down();
  await moveTo(page, 700, 240);
  await expect.poll(async () => (await levels(page) as { music: number }).music).toBeLessThan(0.5);
  await moveTo(page, 100, 600);
  await page.mouse.up();
  await moveTo(page, 900, 240);
  await expect.poll(() => current(page)).toEqual({ ...DEFAULTS, music: 0 });
  await moveTo(page, 600, 320);
  await page.mouse.down();
  await page.waitForTimeout(50);
  await page.mouse.up();
  await clickButton(page, 'Mute');
  await clickButton(page, 'Screen shake');
  const changed = { music: 0, effects: 0.25, muted: true, screenShake: false };
  await expect.poll(() => current(page)).toEqual(changed);
  expect(await levels(page)).toEqual(changed);
  await expect.poll(() => shown(page)).toEqual(expect.arrayContaining(['0%', '25%', 'Mute: on', 'Screen shake: off']));

  await page.reload();
  await skipIntro(page);
  expect(await current(page)).toEqual(changed);
  expect(await levels(page)).toEqual(changed);
  await openSettings(page);
  expect(await shown(page)).toEqual(expect.arrayContaining(['0%', '25%', 'Mute: on', 'Screen shake: off']));

  await watchShaking(page);
  await clickButton(page, 'Reset to defaults');
  await expect.poll(() => current(page)).toEqual(DEFAULTS);
  await expect.poll(() => shown(page)).toEqual(expect.arrayContaining(['50%', '80%', 'Mute: off', 'Screen shake: on']));
  // Switching it on shows what it does.
  await clickButton(page, 'Screen shake');
  expect(await shook(page)).toBe(false);
  await clickButton(page, 'Screen shake');
  await expect.poll(() => shook(page)).toBe(true);
  await clickButton(page, 'Back');
  await waitForScenes(page, ['play', 'menu']);
  expect(errors).toEqual([]);
});

test('settings opened from the pause menu return to it, and the run goes on from the same tick', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await startByClick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(20);
  await clickButton(page, 'pause');
  await waitForScenes(page, ['play', 'pause']);
  const paused = await tick(page);
  await openSettings(page);
  await clickButton(page, 'Back');
  await waitForScenes(page, ['play', 'pause']);
  // Esc does the same, and does not resume the run on the way.
  await openSettings(page);
  await page.keyboard.press('Escape');
  await waitForScenes(page, ['play', 'pause']);
  expect([await tick(page), await phase(page)]).toEqual([paused, 'paused']);
  await clickButton(page, 'Resume');
  await expect.poll(() => tick(page), { timeout: 10_000 }).toBeGreaterThan(paused);
  expect(errors).toEqual([]);
});

test('the screen only shakes in a run while that is switched on', async ({ page }) => {
  await open(page);
  await watchShaking(page);
  await startByClick(page);
  await die(page);
  expect(await shook(page)).toBe(true);
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  await openSettings(page);
  await clickButton(page, 'Screen shake');
  await clickButton(page, 'Back');
  await waitForScenes(page, ['play', 'menu']);
  await watchShaking(page);
  await startByClick(page);
  await die(page);
  expect(await shook(page)).toBe(false);
});

test('screen shake starts switched off when the system asks for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  expect(await current(page)).toEqual({ ...DEFAULTS, screenShake: false });
  // It is only the default: the player may still switch it on.
  await openSettings(page);
  await clickButton(page, 'Screen shake');
  await page.reload();
  await skipIntro(page);
  expect(await current(page)).toEqual(DEFAULTS);
});

test('broken stored settings are repaired', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    localStorage.setItem('five-of-me.settings', '{"music":"loud","effects":40,"muted":true}');
  });
  await open(page);
  expect(await current(page)).toEqual({ music: 0.5, effects: 1, muted: true, screenShake: true });
  expect(errors).toEqual([]);
});

test('without storage the settings still count, and the screen says that they are lost', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('Access denied'); } });
  });
  await open(page);
  await openSettings(page);
  const notice = 'Storage is unavailable: settings are lost when this page closes';
  expect(await shown(page)).not.toContain(notice);
  await clickButton(page, 'Mute');
  await expect.poll(() => shown(page)).toEqual(expect.arrayContaining(['Mute: on', notice]));
  expect(await levels(page)).toMatchObject({ muted: true });
  expect(errors).toEqual([]);
});

test('fullscreen can be switched on and off, and the game is still playable in it', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  test.skip(await page.evaluate(() => !document.fullscreenEnabled), 'This browser does not allow fullscreen');
  await openSettings(page);
  const isFull = (): Promise<boolean> => page.evaluate(() => document.fullscreenElement !== null);
  await clickButton(page, 'Fullscreen');
  await expect.poll(isFull).toBe(true);
  await expect.poll(() => shown(page)).toContain('Fullscreen: on');
  // The size of the window may have changed.
  await page.waitForTimeout(500);
  await clickButton(page, 'Fullscreen');
  await expect.poll(isFull).toBe(false);
  await expect.poll(() => shown(page)).toContain('Fullscreen: off');
  await page.waitForTimeout(500);
  await clickButton(page, 'Back');
  await waitForScenes(page, ['play', 'menu']);
  expect(errors).toEqual([]);
});
