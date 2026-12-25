import { expect, test, type Page } from '@playwright/test';
import {
  autopilotWins, clickButton, die, loseRun, moveTo, open, openNick, phase, scenes, startByClick, texts, tick, toPage, waitForScenes,
  watchErrors,
} from './game';

test.describe.configure({ timeout: 120_000 });

const savedRuns = (page: Page): Promise<number> => page.evaluate(() => window.__fiveOfMe!.board.played.length);

test('from the title to the leaderboard and back, with the mouse only and no request to other sites', async ({ page, baseURL }) => {
  const errors = watchErrors(page);
  const elsewhere: string[] = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL!)) elsewhere.push(request.url());
  });
  await open(page);
  expect(await texts(page)).toEqual(expect.arrayContaining(['Five\nof Me', 'Play', 'Level 1, First Steps', 'Levels', '0 of 9 won', 'Leaderboard', 'Settings']));

  // One click plays.
  await startByClick(page);
  await die(page);
  const loss = await texts(page);
  expect(loss.join()).toMatch(/Best round: \d of 3 guards, \d+% captured/);
  expect(loss).toEqual(expect.arrayContaining(['Play again', 'Main menu', 'Beat the champion', 'Continue']));
  await clickButton(page, 'Continue');
  await waitForScenes(page, ['play', 'results']);
  expect(Object.keys(await page.evaluate(() => window.__fiveOfMe!.buttons))).toEqual(expect.arrayContaining(['Play again', 'Main menu']));
  await openNick(page);
  for (const key of ['F', 'A', 'N']) await clickButton(page, key);
  await clickButton(page, 'Save');
  await waitForScenes(page, ['play', 'board']);
  expect(await texts(page)).toEqual(expect.arrayContaining(['FAN', '1', 'Play again', 'Main menu', 'Watch replay', 'Beat the champion']));
  await clickButton(page, 'Watch replay');
  await waitForScenes(page, ['play', 'replay']);
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  // The best run of the day is behind the menu now, and no longer a demo.
  await expect.poll(async () => (await texts(page)).join()).toMatch(/Best today on this level,FAN, lost, \d of 3 guards, \d+% captured/);
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  expect(elsewhere).toEqual([]);
  expect(errors).toEqual([]);
});

test('a win is played back at normal speed before the results, and a click skips it', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const { timeTicks, members } = await autopilotWins(page);
  await page.evaluate(() => { window.__fiveOfMe!.speed = 4; });
  await startByClick(page);
  await waitForScenes(page, ['play', 'replay']);
  const start = Date.now();
  expect(await texts(page)).toEqual(expect.arrayContaining(['Your win', 'Click to skip', ...Array.from({ length: members }, (_, i) => `${i + 1}`)]));
  await waitForScenes(page, ['play', 'results']);
  // It has run for more than half a second already, and shows the result for a moment.
  expect(Date.now() - start).toBeGreaterThan((timeTicks / 60) * 1000 - 1500);
  expect(await texts(page)).toEqual(expect.arrayContaining([`${(timeTicks / 60).toFixed(2)} s`, `Won with ${members} of me`]));
  expect(await savedRuns(page)).toBe(0);

  await clickButton(page, 'Play again');
  await waitForScenes(page, ['play', 'replay']);
  expect(await savedRuns(page)).toBe(1);
  const at = await toPage(page, { x: 500, y: 300 });
  await page.mouse.click(at.x, at.y);
  await waitForScenes(page, ['play', 'results']);
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  expect(await savedRuns(page)).toBe(2);
  expect(errors).toEqual([]);
});

test('the pause button never costs a shot, and Resume goes on from the same tick', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await startByClick(page);
  await moveTo(page, 300, 300);
  await expect.poll(() => tick(page)).toBeGreaterThan(20);

  // Over the button the character stands still, even with the mouse button held.
  await moveTo(page, 1552, 48);
  const from = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(from + 20);
  const still = await page.evaluate(() => {
    const last = window.__fiveOfMe!.run.current.slice(-10);
    return new Set(last.map((i) => `${i.x} ${i.y} ${i.fire}`)).size;
  });
  expect(still).toBe(1);
  await page.mouse.down();
  await page.waitForTimeout(200);
  await page.mouse.up();
  await waitForScenes(page, ['play', 'pause']);
  const paused = await page.evaluate(() => {
    const { run } = window.__fiveOfMe!;
    return { tick: run.sim.tick, inputs: run.current.length, fired: run.current.some((i) => i.fire) };
  });
  expect(paused).toMatchObject({ inputs: paused.tick, fired: false });
  await page.waitForTimeout(700);
  expect(await tick(page)).toBe(paused.tick);

  await clickButton(page, 'Resume');
  await expect.poll(() => phase(page)).toBe('resuming');
  await expect.poll(async () => (await texts(page)).some((text) => /^[321]$/.test(text))).toBe(true);
  expect(await tick(page)).toBe(paused.tick);
  await expect.poll(() => phase(page)).toBe('playing');
  // Nothing was added or lost.
  expect(await page.evaluate(() => window.__fiveOfMe!.run.current.length === window.__fiveOfMe!.run.sim.tick)).toBe(true);

  // Esc does the same, and the finished run passes verification.
  await page.keyboard.press('Escape');
  await waitForScenes(page, ['play', 'pause']);
  await page.keyboard.press('Escape');
  await expect.poll(() => phase(page)).toBe('playing');
  await loseRun(page);
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  expect(await savedRuns(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('every exit of the pause menu drops the run', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const fresh = (): Promise<unknown> => page.evaluate(() => {
    const { run } = window.__fiveOfMe!;
    return { round: run.round, recordings: run.recordings.length, early: run.sim.tick < 100, even: run.current.length === run.sim.tick };
  });
  const clean = { round: 1, recordings: 0, early: true, even: true };
  for (const [button, after] of [
    ['Restart run', ['play']], ['Levels', ['play', 'levels']], ['Main menu', ['play', 'menu']],
  ] as const) {
    if ((await scenes(page))?.at(-1) !== 'menu') {
      await clickButton(page, 'pause');
      await waitForScenes(page, ['play', 'pause']);
      await clickButton(page, 'Main menu');
      await waitForScenes(page, ['play', 'menu']);
    }
    await startByClick(page);
    // Into the second round, so that there is something to forget.
    await moveTo(page, 690, 640);
    await moveTo(page, 700, 650);
    await expect.poll(() => page.evaluate(() => window.__fiveOfMe!.run.round), { timeout: 20_000 }).toBe(2);
    await clickButton(page, 'pause');
    await waitForScenes(page, ['play', 'pause']);
    await clickButton(page, button);
    await waitForScenes(page, [...after]);
    expect(await fresh(), button).toEqual(clean);
    expect(await phase(page), button).toBe(button === 'Restart run' ? 'playing' : 'idle');
    expect(await savedRuns(page), button).toBe(0);
    if (button === 'Levels') {
      await clickButton(page, 'Main menu');
      await waitForScenes(page, ['play', 'menu']);
    }
  }
  expect(errors).toEqual([]);
});

for (const [name, leave] of [
  ['losing the focus', () => { window.dispatchEvent(new Event('blur')); }],
  ['hiding the tab', () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    // Coming back must not resume by itself.
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }],
] as const) {
  test(`${name} during a round opens the pause menu`, async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    // In a menu it does nothing.
    await page.evaluate(leave);
    await page.waitForTimeout(200);
    expect(await scenes(page)).toEqual(['play', 'menu']);
    await startByClick(page);
    await page.evaluate(leave);
    await waitForScenes(page, ['play', 'pause']);
    const at = await tick(page);
    await page.waitForTimeout(400);
    expect(await tick(page)).toBe(at);
    await clickButton(page, 'Resume');
    await expect.poll(() => tick(page), { timeout: 10_000 }).toBeGreaterThan(at);
    expect(errors).toEqual([]);
  });
}

test('the champion is shown from the leaderboard and after a loss, and does not stay for the next run', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const line = async (): Promise<string | undefined> => (await texts(page)).find((text) => text.startsWith('To beat:'));
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  await clickButton(page, 'Beat the champion');
  await waitForScenes(page, ['play']);
  await expect.poll(line).toMatch(/^To beat: \d of me, \d+\.\d\d s, /);
  await die(page);
  await clickButton(page, 'Beat the champion');
  await waitForScenes(page, ['play']);
  await expect.poll(line).toBeDefined();
  // The lost run counts, under the default nick.
  expect(await savedRuns(page)).toBe(1);
  await die(page);
  await clickButton(page, 'Play again');
  await waitForScenes(page, ['play']);
  await expect.poll(() => tick(page)).toBeGreaterThan(5);
  expect(await line()).toBeUndefined();
  expect(errors).toEqual([]);
});
