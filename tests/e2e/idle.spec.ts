import { expect, test, type Page } from '@playwright/test';
import {
  autopilotWins, clickButton, die, levelId, loseRun, moveTo, open, openNick, phase, pickLevel, scenes, skipIntro, startByClick, stayAwake,
  texts, tick, waitForScenes, walkAway, watchErrors, winLevel,
} from './game';

test.describe.configure({ timeout: 120_000 });

/** Each number stays for a second, which is also how rarely Playwright would look by itself. */
const EVERY_NUMBER = { timeout: 10_000, intervals: [100] };

/**
 * Leaves the present screen alone and measures inside the page what happens.
 * Ends on the main menu, with the run dropped and nothing saved.
 */
async function expectReset(page: Page, limitMs: number): Promise<void> {
  const from = await scenes(page);
  await walkAway(page);
  const seen = await page.evaluate(async () => {
    const game = window.__fiveOfMe!;
    // The moment of the last input, not of this call: on a busy computer it may come much later.
    const start = (window as unknown as { leftAt: number }).leftAt;
    const numbers: number[] = [];
    let warnedAt = 0;
    while (!game.scenes.includes('menu') && performance.now() - start < 90_000) {
      const { countdown } = game;
      if (countdown !== null && countdown !== numbers.at(-1)) numbers.push(countdown);
      if (countdown !== null) warnedAt ||= performance.now() - start;
      await new Promise(requestAnimationFrame);
    }
    return { numbers, warnedAt, ms: performance.now() - start };
  });
  const what = `${from?.join(' ')}: ${JSON.stringify(seen)}`;
  expect(seen.numbers, what).toEqual([5, 4, 3, 2, 1]);
  // Never early. A busy browser may be late.
  expect(seen.warnedAt, what).toBeGreaterThan(limitMs - 5000 - 100);
  expect(seen.ms, what).toBeGreaterThan(limitMs - 100);
  expect(seen.ms, what).toBeLessThan(limitMs + 3000);
  await stayAwake(page);
  await waitForScenes(page, ['play', 'menu']);
  expect(await page.evaluate(() => window.__fiveOfMe!.countdown)).toBeNull();
  expect([await tick(page), await phase(page)]).toEqual([0, 'idle']);
  expect(await page.evaluate(() => window.__fiveOfMe!.board.played.length)).toBe(0);
}

test('the leaderboard, the levels and the settings return to the main menu, with the level of the Challenge', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  for (const [button, scene] of [['Leaderboard', 'board'], ['Settings', 'settings'], ['Levels', 'levels']] as const) {
    await clickButton(page, button);
    await waitForScenes(page, ['play', scene]);
    if (scene === 'levels') {
      await clickButton(page, 'level crossfire');
      await expect.poll(() => levelId(page)).toBe('crossfire');
    }
    await expectReset(page, 10_000);
  }
  expect(await levelId(page)).toBe('first-steps');
  expect(errors).toEqual([]);
});

test('a run, the pause menu and the settings above it are left without saving', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await startByClick(page);
  await expectReset(page, 15_000);
  await startByClick(page);
  await clickButton(page, 'pause');
  await waitForScenes(page, ['play', 'pause']);
  await expectReset(page, 10_000);
  await startByClick(page);
  await clickButton(page, 'pause');
  await waitForScenes(page, ['play', 'pause']);
  await clickButton(page, 'Settings');
  await waitForScenes(page, ['play', 'settings']);
  await expectReset(page, 10_000);
  // The next visitor gets a clean run.
  await startByClick(page);
  expect(await page.evaluate(() => [window.__fiveOfMe!.run.round, window.__fiveOfMe!.run.recordings.length])).toEqual([1, 0]);
  expect(errors).toEqual([]);
});

test('the screens after a loss are left without saving', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await startByClick(page);
  await die(page);
  await expectReset(page, 10_000);
  await startByClick(page);
  await loseRun(page);
  await expectReset(page, 10_000);
  expect(errors).toEqual([]);
});

test('the replay of a win is never cut off, and the results after it are left', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const { timeTicks } = await autopilotWins(page);
  await page.evaluate(() => { window.__fiveOfMe!.speed = 4; });
  await startByClick(page);
  await waitForScenes(page, ['play', 'replay']);
  await walkAway(page);
  await expect.poll(async () => (await scenes(page))?.at(-1), { timeout: (timeTicks / 60) * 1000 + 15_000 }).toBe('results');
  await expectReset(page, 10_000);
  expect(errors).toEqual([]);
});

test('any movement of the mouse takes the warning away', async ({ page }) => {
  await open(page);
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  const countdown = (): Promise<number | null> => page.evaluate(() => window.__fiveOfMe!.countdown);
  await walkAway(page);
  await expect.poll(countdown, { timeout: 10_000 }).not.toBeNull();
  await moveTo(page, 500, 500);
  await expect.poll(countdown).toBeNull();
  expect(await scenes(page)).toEqual(['play', 'board']);
  await expect.poll(countdown, EVERY_NUMBER).toBe(5);
  await page.keyboard.press('a');
  await expect.poll(countdown).toBeNull();
  // The warning lies above the buttons, but does not block them.
  await expect.poll(countdown, EVERY_NUMBER).toBe(5);
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
});

test('a level picked by the last visitor does not stay chosen in the list of levels', async ({ page }) => {
  await open(page);
  await pickLevel(page, 'crossfire');
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  expect(await texts(page)).toContain('Level 1, First Steps');
  // The menu has nowhere to return to and shows a run instead, but it still forgets the visitor.
  await walkAway(page);
  await page.waitForTimeout(62_000);
  expect(await page.evaluate(() => window.__fiveOfMe!.countdown)).toBeNull();
  expect(await scenes(page)).toEqual(['play', 'attract']);
  await stayAwake(page);
  await moveTo(page, 500, 500);
  await waitForScenes(page, ['play', 'menu']);
  await clickButton(page, 'Levels');
  await waitForScenes(page, ['play', 'levels']);
  expect(await levelId(page)).toBe('first-steps');
});

test('a menu that nobody touches shows the best run after 15 s, and any input returns to it', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  for (const input of ['move', 'click', 'key'] as const) {
    await walkAway(page);
    const ms = await page.evaluate(async () => {
      const game = window.__fiveOfMe!;
      while (!game.scenes.includes('attract')) await new Promise(requestAnimationFrame);
      return performance.now() - (window as unknown as { leftAt: number }).leftAt;
    });
    expect(ms).toBeGreaterThan(15_000 - 100);
    expect(ms).toBeLessThan(18_000);
    await waitForScenes(page, ['play', 'attract']);
    expect(await texts(page)).toContain('Click to play');
    if (input === 'key') await page.keyboard.press('a');
    else await moveTo(page, input === 'move' ? 500 : 700, 400);
    if (input === 'click') await page.mouse.click(700, 400);
    await waitForScenes(page, ['play', 'menu']);
    // The input that wakes the menu presses nothing in it.
    await page.waitForTimeout(300);
    expect(await scenes(page), input).toEqual(['play', 'menu']);
  }
  expect([await tick(page), await phase(page)]).toEqual([0, 'idle']);
  expect(errors).toEqual([]);
});

for (const booth of [false, true]) {
  test(`with booth mode ${booth ? 'on, the next visitor starts at level 1' : 'off, the Challenge goes on'}`, async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await page.evaluate((on) => localStorage.setItem('five-of-me.booth-mode', on ? 'on' : 'off'), booth);
    await page.reload();
    await skipIntro(page);
    await winLevel(page);
    await openNick(page);
    await page.keyboard.type('VISITOR');
    await page.keyboard.press('Enter');
    await waitForScenes(page, ['play', 'board']);
    await clickButton(page, 'Main menu');
    await waitForScenes(page, ['play', 'menu']);
    // Still the same visitor.
    expect(await texts(page)).toContain('Level 2, Three Lanes');
    // Once from another screen, and once from the menu itself.
    if (!booth) {
      await clickButton(page, 'Leaderboard');
      await waitForScenes(page, ['play', 'board']);
    }
    await walkAway(page);
    // The leaderboard names its level as well, so the return has to be over before the menu is read.
    if (!booth) await expect.poll(() => scenes(page), { timeout: 30_000 }).toEqual(['play', 'menu']);
    await expect.poll(async () => (await texts(page)).find((text) => text.startsWith('Level ')), { timeout: 80_000 })
      .toBe(booth ? 'Level 1, First Steps' : 'Level 2, Three Lanes');
    expect(await scenes(page)).toEqual(['play', 'menu']);
    expect(await page.evaluate(() => window.__fiveOfMe!.progress.won)).toBe(booth ? 0 : 1);
    expect(await page.evaluate(() => localStorage.getItem('five-of-me.nick'))).toBe(booth ? null : 'VISITOR');
    // The leaderboard is never touched by this.
    expect(await page.evaluate(() => window.__fiveOfMe!.board.played.length)).toBe(1);
    expect(errors).toEqual([]);
  });
}

test('a forgotten admin screen closes itself after a minute', async ({ page }) => {
  await open(page);
  await moveTo(page, 40, 860);
  await page.mouse.down();
  await expect.poll(() => scenes(page), { timeout: 15_000 }).toEqual(['play', 'admin']);
  await page.mouse.up();
  await expectReset(page, 60_000);
});
