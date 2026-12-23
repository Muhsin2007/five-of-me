import { expect, test, type Page } from '@playwright/test';
import type {} from '../../src/main';
import { clickButton, open, startByClick, toPage, waitForScenes, watchErrors } from './game';

/** Opens the game and starts a run. Returns the centre of the canvas. */
async function start(page: Page): Promise<{ x: number; y: number }> {
  await open(page);
  await startByClick(page);
  return toPage(page, { x: 800, y: 450 });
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

test('the black bars skip the intro, and the mouse keeps aiming over them', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 800, height: 800 });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => window.__fiveOfMe?.scenes)).toEqual(['play', 'intro']);
  const box = (await page.locator('canvas').boundingBox())!;
  expect(box.y).toBeGreaterThan(40);
  await expect(async () => {
    if ((await page.evaluate(() => window.__fiveOfMe!.scenes)).includes('intro')) await page.mouse.click(400, 20);
    expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'menu']);
  }).toPass();

  // The click that starts the run does not shoot, and one on a bar aims at the edge of the map.
  await clickButton(page, 'Play');
  await expect.poll(() => ticksPlayed(page)).toBeGreaterThan(20);
  expect(await page.evaluate(() => window.__fiveOfMe!.run.current.some((i) => i.fire))).toBe(false);
  await page.mouse.move(400, 20);
  await page.mouse.down();
  await expect.poll(() => page.evaluate(() => window.__fiveOfMe!.run.current.at(-1))).toMatchObject({ y: 0, fire: true });
  await page.mouse.up();
  expect(errors).toEqual([]);
});

test('the intro ends by itself within 2.5 seconds and does not come back between players', async ({ page }) => {
  // Watched from inside the page, because a busy browser answers a test late. Only frames that still
  // show the intro count: a slow computer needs a moment to build the menu.
  await page.addInitScript(() => {
    const seen: number[] = [];
    (window as unknown as { introSeen: number[] }).introSeen = seen;
    const look = (): void => {
      if (window.__fiveOfMe?.scenes.includes('intro')) seen.push(performance.now());
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__fiveOfMe?.scenes.includes('menu'), undefined, { timeout: 30_000 });
  const seen = await page.evaluate(() => (window as unknown as { introSeen: number[] }).introSeen);
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.at(-1)! - seen[0]!).toBeLessThan(2500);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'menu']);
  await startByClick(page);
  await page.keyboard.press('Escape');
  await waitForScenes(page, ['play', 'pause']);
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
});
