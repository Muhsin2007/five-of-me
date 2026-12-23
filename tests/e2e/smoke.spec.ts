import { expect, test, type Page } from '@playwright/test';
import type {} from '../../src/main';

/** Collects everything the page complains about. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console error: ${message.text()}`);
  });
  return errors;
}

/** Opens the game and clicks to start. Returns the centre of the canvas. */
async function start(page: Page): Promise<{ x: number; y: number }> {
  await page.goto('/');
  await page.waitForFunction(() => window.__fiveOfMe !== undefined);
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // The first click may land before the scene has been created, so repeat it.
  await expect(async () => {
    await page.mouse.click(centre.x, centre.y);
    expect(await ticksPlayed(page)).toBeGreaterThan(0);
  }).toPass();
  return centre;
}

/** Ticks simulated in this run, over all rounds. */
function ticksPlayed(page: Page): Promise<number> {
  return page.evaluate(() => {
    const { run } = window.__fiveOfMe!;
    return (run.round - 1) * 100_000 + run.sim.tick;
  });
}

test('starts on a click, and moves and shoots without errors', async ({ page }) => {
  const errors = watchErrors(page);
  const centre = await start(page);
  const before = await ticksPlayed(page);

  // Walk away from the spawn, then stand still and hold fire.
  await page.mouse.move(centre.x - 200, centre.y - 100);
  await page.waitForTimeout(700);
  await page.mouse.move(centre.x, centre.y - 100);
  await page.mouse.down();
  await page.waitForTimeout(1000);
  await page.mouse.up();
  await page.mouse.move(centre.x + 100, centre.y);
  await page.waitForTimeout(1000);

  const inputs = await page.evaluate(() => {
    const { run } = window.__fiveOfMe!;
    const all = [...run.recordings.flat(), ...run.current];
    return { moved: all.some((i) => !i.fire && i.x !== all[0]!.x), fired: all.some((i) => i.fire) };
  });
  expect(await ticksPlayed(page)).toBeGreaterThan(before);
  expect(inputs).toEqual({ moved: true, fired: true });
  expect(errors).toEqual([]);
});

test('R restarts with a clean run every time', async ({ page }) => {
  const errors = watchErrors(page);
  const centre = await start(page);

  for (let restart = 0; restart < 5; restart++) {
    await page.mouse.move(centre.x - 100 + restart * 40, centre.y);
    await expect.poll(() => ticksPlayed(page)).toBeGreaterThan(20);

    const old = await page.evaluateHandle(() => window.__fiveOfMe!.run);
    await page.keyboard.press('r');
    await page.waitForFunction((previous) => window.__fiveOfMe!.run !== previous, old);
    const fresh = await page.evaluate(() => {
      const { run } = window.__fiveOfMe!;
      const { round, recordings, current, finished, sim } = run;
      return {
        round,
        recordings: recordings.length,
        finished,
        members: sim.members.length,
        // Nothing of the old round may be left in the new recording.
        inputsMatchTicks: current.length === sim.tick,
        startedOver: sim.tick < 60,
      };
    });
    expect(fresh).toEqual({
      round: 1, recordings: 0, finished: false, members: 1, inputsMatchTicks: true, startedOver: true,
    });
  }
  const last = await ticksPlayed(page);
  await expect.poll(() => ticksPlayed(page)).toBeGreaterThan(last);
  expect(errors).toEqual([]);
});

test('a click on the black bars starts the game without shooting', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 800 });
  await page.goto('/');
  await page.waitForFunction(() => window.__fiveOfMe !== undefined);
  const box = (await page.locator('canvas').boundingBox())!;
  expect(box.y).toBeGreaterThan(40);
  await expect(async () => {
    await page.mouse.move(400, 20);
    await page.mouse.down();
    await page.waitForTimeout(300);
    expect(await ticksPlayed(page)).toBeGreaterThan(0);
  }).toPass();
  const fired = await page.evaluate(() => window.__fiveOfMe!.run.current.some((i) => i.fire));
  expect(fired).toBe(false);
});
