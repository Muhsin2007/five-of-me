import { expect, test, type Page } from '@playwright/test';
import {
  clickButton, levelId, open, pickLevel, scenes, skipIntro, startByClick, stayAwake, texts, tick, toPage, waitForScenes, watchErrors,
  winLevel,
} from './game';

test.describe.configure({ timeout: 150_000 });

const progress = (page: Page): Promise<{ won: number; met: readonly string[]; bests: string[] }> => page.evaluate(() => {
  const { won, met, best } = window.__fiveOfMe!.progress;
  return { won, met, bests: Object.keys(best) };
});
const mode = (page: Page): Promise<string> => page.evaluate(() => window.__fiveOfMe!.mode);

/** A player who has won this many levels already and knows every enemy, unless told otherwise. */
async function openWith(page: Page, won: number, met: string[] = ['shield', 'sniper', 'scout']): Promise<void> {
  await page.addInitScript((data) => {
    localStorage.setItem('five-of-me.progress', localStorage.getItem('five-of-me.progress') ?? data);
  }, JSON.stringify({ won, met, best: {} }));
  await open(page);
}

test('a win opens the next level, one click goes on to it, and a reload keeps the progress', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  expect(await texts(page)).toContain('Level 1, First Steps');
  await winLevel(page);
  expect(await progress(page)).toEqual({ won: 1, met: [], bests: ['first-steps'] });
  await clickButton(page, 'Next level');
  await waitForScenes(page, ['play']);
  expect([await levelId(page), await mode(page)]).toEqual(['three-lanes', 'challenge']);
  expect(await page.evaluate(() => window.__fiveOfMe!.board.played.map((run) => [run.mapId, run.nick, run.won])))
    .toEqual([['first-steps', 'YOU', true]]);

  await page.reload();
  await skipIntro(page);
  expect(await progress(page)).toEqual({ won: 1, met: [], bests: ['first-steps'] });
  expect(await texts(page)).toContain('Level 2, Three Lanes');
  await startByClick(page);
  expect(await levelId(page)).toBe('three-lanes');
  expect(errors).toEqual([]);
});

test('the leaderboard after a win also leads to the next level', async ({ page }) => {
  await open(page);
  await winLevel(page);
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  // Another leaderboard has nothing to do with the win.
  await clickButton(page, 'Alarm');
  await expect.poll(() => texts(page)).not.toContain('Next level');
  await clickButton(page, 'First Steps');
  await clickButton(page, 'Next level');
  await expect.poll(() => levelId(page)).toBe('three-lanes');
});

test('a win of a level from the list counts as a best result, but opens nothing', async ({ page }) => {
  await open(page);
  await pickLevel(page, 'crossfire');
  await winLevel(page);
  expect(await texts(page)).toContain('Play again');
  expect(await texts(page)).not.toContain('Next level');
  expect(await progress(page)).toEqual({ won: 0, met: [], bests: ['crossfire'] });
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  expect(await texts(page)).toContain('Level 1, First Steps');
  expect(await texts(page)).toContain('1 of 9 won');
  await clickButton(page, 'Levels');
  await waitForScenes(page, ['play', 'levels']);
  // The only card with a result. The level is still the chosen one, so its details show the result too.
  expect((await texts(page)).filter((text) => /^\d of me, \d+\.\d\d s$/.test(text))).toHaveLength(2);
});

test('a new enemy is introduced once, for at most 2.5 s, and any click skips it', async ({ page }) => {
  const errors = watchErrors(page);
  await openWith(page, 3, []);
  await page.evaluate(() => {
    const seen: number[] = [];
    (window as unknown as { met: number[] }).met = seen;
    const look = (): void => {
      if (window.__fiveOfMe!.scenes.includes('meet')) seen.push(performance.now());
      requestAnimationFrame(look);
    };
    look();
  });
  await clickButton(page, 'Play');
  await expect.poll(() => scenes(page)).toEqual(['play', 'meet']);
  expect(await texts(page)).toEqual(expect.arrayContaining(['Shield', 'Hit it from behind.']));
  expect(await tick(page)).toBe(0);
  await waitForScenes(page, ['play']);
  const seen = await page.evaluate(() => (window as unknown as { met: number[] }).met);
  expect(seen.at(-1)! - seen[0]!).toBeLessThan(2500);
  await expect.poll(() => tick(page)).toBeGreaterThan(0);

  // Neither in the next run nor after a reload.
  await page.reload();
  await skipIntro(page);
  expect((await progress(page)).met).toEqual(['shield']);
  await clickButton(page, 'Play');
  await expect.poll(() => tick(page)).toBeGreaterThan(0);
  await clickButton(page, 'pause');
  await waitForScenes(page, ['play', 'pause']);
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);

  await pickLevel(page, 'long-shot');
  await stayAwake(page);
  await clickButton(page, 'Play');
  await expect.poll(() => scenes(page)).toEqual(['play', 'meet']);
  const at = await toPage(page, { x: 800, y: 700 });
  await page.mouse.move(at.x, at.y);
  await expect(async () => {
    // Too early a click is ignored, so it takes a second one then.
    await page.mouse.up();
    if ((await scenes(page))?.includes('meet')) await page.mouse.down();
    await expect.poll(() => scenes(page), { timeout: 500, intervals: [50] }).toEqual(['play']);
  }).toPass({ intervals: [50] });
  // The click that skips it is not a shot, not even while the button stays down.
  await expect.poll(() => tick(page)).toBeGreaterThan(10);
  await page.mouse.up();
  expect(await page.evaluate(() => window.__fiveOfMe!.run.current.slice(0, 10).some((input) => input.fire))).toBe(false);
  expect(errors).toEqual([]);
});

test('the last level leads to the ending with all five heroes', async ({ page }) => {
  const errors = watchErrors(page);
  await openWith(page, 8);
  expect(await texts(page)).toContain('Level 9, Two Places at Once');
  await winLevel(page);
  await clickButton(page, 'Next level');
  await waitForScenes(page, ['play', 'ending']);
  expect(await texts(page)).toEqual(expect.arrayContaining(['All nine levels won', 'Levels', 'Main menu']));
  expect((await progress(page)).won).toBe(9);
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  // There is always something to play.
  expect(await texts(page)).toContain('Level 9, Two Places at Once');
  await startByClick(page);
  expect(errors).toEqual([]);
});
