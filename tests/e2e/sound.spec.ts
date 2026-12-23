import { expect, test } from '@playwright/test';
import { clickButton, die, open, startByClick, waitForScenes, watchErrors } from './game';

/** The WebKit that Playwright offers for Windows is built without Web Audio, unlike Safari. */
const NO_WEB_AUDIO = 'This browser has no Web Audio at all';

test('the page is silent until the first click, and then plays what happens', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.waitForFunction(() => window.__fiveOfMe?.scenes.includes('menu'), undefined, { timeout: 15_000 });
  expect(await page.evaluate(() => [window.__fiveOfMe!.audio.state, window.__fiveOfMe!.heard.length])).toEqual(['locked', 0]);
  test.skip(await page.evaluate(() => !('AudioContext' in window)), NO_WEB_AUDIO);
  await page.waitForTimeout(500);
  await startByClick(page);
  expect(await page.evaluate(() => window.__fiveOfMe!.audio.state)).not.toBe('locked');
  await die(page);
  const heard = await page.evaluate(() => [...window.__fiveOfMe!.heard]);
  expect(heard).toEqual(expect.arrayContaining(['click', 'round', 'lock', 'guardShot', 'memberDied', 'loss']));
  // Every shot of a guard is announced.
  expect(heard.indexOf('lock')).toBeLessThan(heard.indexOf('guardShot'));
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  expect(await page.evaluate(() => window.__fiveOfMe!.heard.slice(-2))).toEqual(['hover', 'click']);
  expect(errors).toEqual([]);
});

test('without Web Audio the game is playable and only warns once', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { AudioContext: unknown }).AudioContext = class { constructor() { throw new Error('No sound here'); } };
  });
  const errors = watchErrors(page);
  const warnings: string[] = [];
  page.on('console', (message) => { if (message.text().includes('no Web Audio')) warnings.push(message.text()); });
  await open(page);
  await startByClick(page);
  await clickButton(page, 'pause');
  await waitForScenes(page, ['play', 'pause']);
  expect(warnings).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('the loudest moment does not clip, few sounds play at once, and every layer adds to the music', async ({ page }) => {
  await page.goto('/tests/e2e/harness.html');
  test.skip(await page.evaluate(() => !('OfflineAudioContext' in window)), NO_WEB_AUDIO);
  const result = await page.evaluate(async () => {
    const { AudioEngine } = await import('/src/audio/AudioEngine.ts' as string) as typeof import('../../src/audio/AudioEngine');
    const { Music } = await import('/src/audio/Music.ts' as string) as typeof import('../../src/audio/Music');
    const { SOUNDS } = await import('/src/audio/sounds.ts' as string) as typeof import('../../src/audio/sounds');
    const RATE = 44_100;
    const measure = (samples: Float32Array): { peak: number; rms: number } => {
      let peak = 0;
      let sum = 0;
      for (const value of samples) {
        peak = Math.max(peak, Math.abs(value));
        sum += value * value;
      }
      return { peak, rms: Math.sqrt(sum / samples.length) };
    };

    const context = new OfflineAudioContext(1, RATE * 2, RATE);
    const engine = new AudioEngine(() => context);
    engine.setLevels({ music: 1, effects: 1, muted: false });
    engine.unlock();
    engine.setMusic(5);
    engine.setTension(1);
    for (const cue of Object.keys(SOUNDS)) engine.play(cue as keyof typeof SOUNDS);
    const { playing } = engine;
    // However full it is, the warning of a guard is always heard.
    const heard: string[] = [];
    const crowded = new AudioEngine(() => new OfflineAudioContext(1, RATE, RATE));
    crowded.onPlay = (cue) => { heard.push(cue); };
    crowded.unlock();
    for (const cue of ['win', 'loss', 'round', 'memberDied', 'guardShot', 'capture', 'hit', 'shot', 'lock'] as const) crowded.play(cue);
    const all = measure((await context.startRendering()).getChannelData(0));

    const silent = new OfflineAudioContext(1, RATE, RATE);
    const muted = new AudioEngine(() => silent);
    muted.setLevels({ music: 1, effects: 1, muted: true });
    muted.unlock();
    muted.play('win');
    const quiet = measure((await silent.startRendering()).getChannelData(0));

    const layers: number[] = [];
    for (let i = 0; i <= 5; i++) {
      const own = new OfflineAudioContext(1, RATE * 5, RATE);
      const noise = own.createBuffer(1, RATE, RATE);
      noise.getChannelData(0).forEach((_, k, data) => { data[k] = ((k * 7919) % 2000) / 1000 - 1; });
      const music = new Music(own, own.destination, noise);
      music.setLayers(i);
      music.update(5);
      layers.push(measure((await own.startRendering()).getChannelData(0)).rms);
    }
    return { all, playing, last: heard.at(-1),  quiet, layers };
  });
  test.info().annotations.push({ type: 'sound', description: JSON.stringify(result) });
  console.log(test.info().project.name, JSON.stringify(result));
  expect(result.all.peak).toBeGreaterThan(0.2);
  expect(result.all.peak).toBeLessThan(0.96);
  expect(result.playing).toBeLessThanOrEqual(6);
  expect(result.last).toBe('lock');
  expect(result.quiet.peak).toBe(0);
  const [menu, ...run] = result.layers;
  expect(menu).toBeGreaterThan(0.005);
  for (let i = 1; i < run.length; i++) expect(run[i], `layer ${i + 1}`).toBeGreaterThan(run[i - 1]!);
  // The menu is quieter than a full team.
  expect(menu).toBeLessThan(run[4]!);
});
