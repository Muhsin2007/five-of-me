import { expect, test, type Page } from '@playwright/test';
import { clickButton, loseRun, open, skipIntro, startByClick, texts, waitForScenes, watchErrors } from './game';

test.describe.configure({ timeout: 120_000 });

const MAPS = [['three-lanes', 'Three Lanes'], ['crossfire', 'Crossfire'], ['timing', 'Timing']] as const;

const mapId = (page: Page): Promise<string> => page.evaluate(() => window.__fiveOfMe!.run.map.id);
const objects = (page: Page): Promise<number> => page.evaluate(() => window.__fiveOfMe!.objects);

async function openMaps(page: Page): Promise<void> {
  await clickButton(page, 'Maps');
  await waitForScenes(page, ['play', 'maps']);
}

for (const [id, name] of MAPS) {
  test(`a run on ${name} is saved on its own leaderboard only`, async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await openMaps(page);
    if (id !== 'three-lanes') await clickButton(page, `map ${id}`);
    await expect.poll(() => mapId(page)).toBe(id);
    expect(await page.evaluate(() => window.__fiveOfMe!.run.sim.tick)).toBe(0);
    await startByClick(page);
    await loseRun(page);
    await page.keyboard.type('MAPFAN');
    await page.keyboard.press('Enter');
    await waitForScenes(page, ['play', 'board']);
    expect(await texts(page)).toEqual(expect.arrayContaining([`LEADERBOARD - ${name}`, 'MAPFAN', '#1', 'Play again']));

    // Also after a reload, when the runs come from storage.
    await page.reload();
    await skipIntro(page);
    await clickButton(page, 'Leaderboard');
    await waitForScenes(page, ['play', 'board']);
    for (const [other, otherName] of MAPS) {
      await clickButton(page, otherName);
      await expect.poll(() => texts(page)).toContain(`LEADERBOARD - ${otherName}`);
      await clickButton(page, 'All time');
      await expect.poll(async () => (await texts(page)).filter((text) => text === 'DEMO')).toHaveLength(5);
      expect((await texts(page)).includes('MAPFAN'), otherName).toBe(other === id);
    }
    expect(errors).toEqual([]);
  });
}

test('one click on a selected map starts it, and Play again keeps it', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await openMaps(page);
  await clickButton(page, 'map timing');
  await expect.poll(() => mapId(page)).toBe('timing');
  await clickButton(page, 'map timing');
  await expect.poll(() => page.evaluate(() => window.__fiveOfMe!.run.sim.tick)).toBeGreaterThan(0);
  await loseRun(page);
  await clickButton(page, 'Skip');
  await waitForScenes(page, ['play', 'board']);
  await clickButton(page, 'Play again');
  await waitForScenes(page, ['play']);
  expect(await mapId(page)).toBe('timing');
  expect(errors).toEqual([]);
});

test('the leaderboard starts the map it shows, and nothing of the old map remains', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await openMaps(page);
  const before = await objects(page);
  // Three Lanes is selected already: a click on it would start the run.
  for (const id of ['crossfire', 'three-lanes', 'timing']) {
    await clickButton(page, `map ${id}`);
    await expect.poll(() => mapId(page)).toBe(id);
  }
  expect(await objects(page)).toBe(before);

  // The menu keeps the map, and so does Play.
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  expect(await texts(page)).toContain('Map: Timing');
  // A whole run, so that there is something that could be left over.
  await startByClick(page);
  const playing = await objects(page);
  await loseRun(page);
  expect(await page.evaluate(() => window.__fiveOfMe!.run.recordings.length)).toBeGreaterThan(0);
  await clickButton(page, 'Skip');
  await waitForScenes(page, ['play', 'board']);
  expect(await texts(page)).toContain('LEADERBOARD - Timing');
  await clickButton(page, 'Crossfire');
  await expect.poll(() => texts(page)).toContain('LEADERBOARD - Crossfire');
  await clickButton(page, 'Play');
  await waitForScenes(page, ['play']);
  const fresh = await page.evaluate(() => {
    const { run } = window.__fiveOfMe!;
    const { x, y } = run.current[0] ?? run.map.spawn;
    return { id: run.map.id, simMap: run.sim.map.id, round: run.round, recordings: run.recordings.length, start: [x, y] };
  });
  expect(fresh).toEqual({ id: 'crossfire', simMap: 'crossfire', round: 1, recordings: 0, start: [800, 840] });
  expect(await objects(page)).toBe(playing);
  // The cards are gone while playing.
  expect(await page.evaluate(() => Object.keys(window.__fiveOfMe!.buttons))).toEqual(['pause']);
  expect(errors).toEqual([]);
});
