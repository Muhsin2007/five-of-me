import { expect, test, type Page } from '@playwright/test';
import { clickButton, die, loseRun, moveTo, open, startByClick, texts, toPage, waitForScenes, watchErrors } from './game';

test.describe.configure({ timeout: 120_000 });

const savedRuns = (page: Page): Promise<number> => page.evaluate(() => {
  const { board, run } = window.__fiveOfMe!;
  return board.runs(run.map.id).filter((r) => r.source === 'player').length;
});

test('a run played with changed values is never saved, even after a reset', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const panel = page.locator('#tuning');
  await expect(panel).toBeHidden();
  await page.keyboard.press('F2');
  await expect(panel).toBeVisible();

  const aim = page.locator('input[name="guardAimTicks number"]');
  await expect(aim).toHaveValue('36');
  await aim.fill('20');
  await aim.press('Tab');
  await expect(panel).toContainText('this run will not be saved');
  // Neither clicks nor keys in the panel start the game behind it.
  await panel.locator('strong').click();
  await page.locator('input[name="roundTicks range"]').click();
  await aim.click();
  await page.keyboard.press('r');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__fiveOfMe!.run.sim.tick)).toBe(0);

  await startByClick(page);
  await expect.poll(() => page.evaluate(() => window.__fiveOfMe!.run.sim.tick)).toBeGreaterThan(5);
  await page.getByText('Reset to defaults').click();
  await expect(aim).toHaveValue('36');
  await die(page, 'results');
  expect(await texts(page)).toContain('This was a practice run, so it was not saved.');
  expect(await savedRuns(page)).toBe(0);

  // The panel covers a button of this screen.
  await page.keyboard.press('F2');
  await expect(panel).toBeHidden();
  // The next run is played with the shipped numbers from start to end.
  await clickButton(page, 'Play again');
  await waitForScenes(page, ['play']);
  await loseRun(page);
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  expect(await savedRuns(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('the panel restarts the round and copies the values', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await startByClick(page);
  await page.keyboard.press('F2');
  await expect.poll(() => page.evaluate(() => window.__fiveOfMe!.run.sim.tick)).toBeGreaterThan(60);
  const before = await page.evaluateHandle(() => window.__fiveOfMe!.run.sim);
  await page.getByText('Restart round').click();
  const after = await page.evaluate((old) => {
    const { run } = window.__fiveOfMe!;
    return { fresh: run.sim !== old, round: run.round, practice: run.practice, even: run.current.length === run.sim.tick };
  }, before);
  expect(after).toEqual({ fresh: true, round: 1, practice: true, even: true });

  await page.evaluate(() => {
    const seen = window as unknown as { copied?: string };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { seen.copied = text; } } });
  });
  await page.getByText('Copy JSON').click();
  await expect(page.locator('#tuning')).toContainText('Copied');
  const copied = await page.evaluate(() => (window as unknown as { copied: string }).copied);
  expect(JSON.parse(copied)).toMatchObject({ SIM: { guardAimTicks: 36, guardRadius: 22 }, FLOW: { afterDeathSpeed: 3 } });
  expect(errors).toEqual([]);
});

test('after a click on the game its keys work again, and a button released over the panel is let go', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.keyboard.press('F2');
  await page.locator('input[name="guardAimTicks number"]').click();
  await startByClick(page);
  const first = await page.evaluateHandle(() => window.__fiveOfMe!.run);
  await page.keyboard.press('r');
  await expect.poll(() => page.evaluate((run) => window.__fiveOfMe!.run !== run, first)).toBe(true);

  const fires = (): Promise<unknown> => page.evaluate(() => window.__fiveOfMe!.run.current.at(-1)?.fire);
  await moveTo(page, 300, 300);
  await page.mouse.down();
  await expect.poll(async () => Boolean(await fires())).toBe(true);
  const title = (await page.locator('#tuning strong').boundingBox())!;
  await page.mouse.move(title.x + 5, title.y + 5);
  await page.mouse.up();
  await expect.poll(async () => Boolean(await fires())).toBe(false);
  expect(errors).toEqual([]);
});

test('changed values stop a replay and saving, with a reason', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.keyboard.press('F2');
  const capture = page.locator('input[name="captureTicks number"]');
  const change = async (): Promise<void> => {
    await capture.fill('200');
    await capture.press('Tab');
  };
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  await clickButton(page, 'row COMETBOT');
  await expect.poll(() => page.evaluate(() => (window.__fiveOfMe!.replay?.sim.tick ?? 0) > 5)).toBe(true);
  await change();
  await expect.poll(() => texts(page)).toContain('Replays need the default values');
  await page.getByText('Reset to defaults').click();
  await waitForScenes(page, ['play', 'replay']);
  const at = await toPage(page, { x: 500, y: 300 });
  await page.mouse.click(at.x, at.y);
  await waitForScenes(page, ['play', 'board']);

  await clickButton(page, 'Play');
  await waitForScenes(page, ['play']);
  await loseRun(page);
  await change();
  await clickButton(page, 'Leaderboard');
  await expect.poll(() => texts(page)).toContain('Reset the tuning values first');
  expect(await savedRuns(page)).toBe(0);
  await page.getByText('Reset to defaults').click();
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  expect(await savedRuns(page)).toBe(1);
  expect(errors).toEqual([]);
});
