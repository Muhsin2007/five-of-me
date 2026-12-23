import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { clickButton, die, levelId, moveTo, open, scenes, skipIntro, startByClick, texts, waitForScenes, watchErrors } from './game';

test.describe.configure({ timeout: 120_000 });

async function playOnce(page: Page): Promise<void> {
  await startByClick(page);
  await die(page);
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
}

async function openAdmin(page: Page): Promise<void> {
  await moveTo(page, 40, 860);
  await page.mouse.down();
  // A busy Firefox can report the press seconds late. The test above checks that 3 s are needed.
  await expect.poll(() => scenes(page), { timeout: 15_000 }).toEqual(['play', 'admin']);
  await page.mouse.up();
  await waitForScenes(page, ['play', 'admin']);
}

const played = (page: Page): Promise<number> => page.evaluate(() => window.__fiveOfMe!.board.played.length);

test('the admin screen needs a long press in the corner', async ({ page }) => {
  await open(page);
  await moveTo(page, 40, 860);
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
  await page.waitForTimeout(2000);
  expect(await scenes(page)).toEqual(['play', 'menu']);
  // Leaving the corner ends it too.
  await page.mouse.down();
  await page.waitForTimeout(1000);
  await moveTo(page, 400, 600);
  await page.waitForTimeout(2500);
  await page.mouse.up();
  expect(await scenes(page)).toEqual(['play', 'menu']);
});

test('staff can export, delete one run, clear the day and choose what visitors find', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.evaluate(() => { window.__fiveOfMe!.speed = 4; });
  for (let i = 0; i < 3; i++) await playOnce(page);
  expect(await played(page)).toBe(3);

  await openAdmin(page);
  expect(await texts(page)).toContain('Runs: 3, wins: 0, median win -');
  const download = page.waitForEvent('download');
  await clickButton(page, 'Export CSV');
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^five-of-me-\d{4}-\d\d-\d\d\.csv$/);
  const lines = readFileSync(await file.path(), 'utf8').trim().split(/\r?\n/);
  expect(lines).toHaveLength(4);

  // Deleting asks first.
  const rows = (): Promise<string[]> => page.evaluate(() =>
    Object.keys(window.__fiveOfMe!.buttons).filter((name) => name.startsWith('delete ')));
  const [first] = await rows();
  await clickButton(page, first!);
  await expect.poll(() => texts(page)).toContain('Delete the run of YOU?');
  await clickButton(page, 'Cancel');
  await expect.poll(rows).toHaveLength(3);
  await clickButton(page, first!);
  await clickButton(page, 'Delete');
  await expect.poll(rows).toHaveLength(2);
  expect(await rows()).not.toContain(first);

  await clickButton(page, 'Crossfire');
  await expect.poll(() => texts(page)).toContain('No runs of players on this level');
  await clickButton(page, 'default level');
  await expect.poll(() => texts(page)).toContain('Free Play opens with Crossfire');
  expect(await texts(page)).toContain('Booth mode: off');
  await clickButton(page, 'booth mode');
  await expect.poll(() => texts(page)).toEqual(expect.arrayContaining(['Booth mode: on', 'Every new visitor starts at level 1']));

  // All of it is still true after a reload.
  await page.reload();
  await skipIntro(page);
  expect(await texts(page)).toContain('Level 1: First Steps');
  await clickButton(page, 'Free Play');
  await waitForScenes(page, ['play', 'levels']);
  expect(await levelId(page)).toBe('crossfire');
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  await expect.poll(() => played(page)).toBe(2);
  await openAdmin(page);
  expect(await texts(page)).toContain('Booth mode: on');
  await clickButton(page, 'Clear today');
  await expect.poll(() => texts(page)).toContain('Delete all runs of today (2), on every level?');
  await clickButton(page, 'Delete');
  await expect.poll(() => played(page)).toBe(0);
  await page.reload();
  await skipIntro(page);
  await page.waitForTimeout(500);
  expect(await played(page)).toBe(0);
  // The demo runs are not touched.
  expect(await page.evaluate(() => window.__fiveOfMe!.board.runs('crossfire').length)).toBe(3);
  expect(errors).toEqual([]);
});
