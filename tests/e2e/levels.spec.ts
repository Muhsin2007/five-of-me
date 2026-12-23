import { expect, test, type Page } from '@playwright/test';
import {
  clickButton, levelId, loseRun, open, pickLevel, scenes, skipIntro, startByClick, texts, tick, waitForScenes, watchErrors,
} from './game';

test.describe.configure({ timeout: 150_000 });

const NAMES = [
  'First Steps', 'Three Lanes', 'Crossfire', 'Shield Wall', 'Timing', 'Long Shot', 'Alarm', 'Full House', 'Two Places at Once',
];

const objects = (page: Page): Promise<number> => page.evaluate(() => window.__fiveOfMe!.objects);

for (const [id, name] of [['three-lanes', 'Three Lanes'], ['shield-wall', 'Shield Wall'], ['two-places', 'Two Places at Once']] as const) {
  test(`${name} is locked in the Challenge, starts in Free Play, and its run is on its own leaderboard only`, async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await pickLevel(page, id);
    expect(await tick(page)).toBe(0);
    await clickButton(page, 'Challenge');
    await expect.poll(() => levelId(page)).toBe('first-steps');
    // A click on a locked card does nothing.
    await clickButton(page, `level ${id}`);
    await page.waitForTimeout(300);
    expect([await levelId(page), await scenes(page)]).toEqual(['first-steps', ['play', 'levels']]);
    expect((await texts(page)).filter((text) => /^Win level \d first$/.test(text))).toHaveLength(8);
    await clickButton(page, 'Free Play');
    await expect.poll(() => levelId(page)).toBe(id);
    expect((await texts(page)).join()).not.toContain('first');

    await startByClick(page);
    await loseRun(page);
    await page.keyboard.type('MAPFAN');
    await page.keyboard.press('Enter');
    await waitForScenes(page, ['play', 'board']);
    expect(await texts(page)).toEqual(expect.arrayContaining([
      `LEADERBOARD - ${NAMES.indexOf(name) + 1}. ${name}`, 'MAPFAN', '#1', 'Play again',
    ]));

    // Also after a reload, when the runs come from storage.
    await page.reload();
    await skipIntro(page);
    await clickButton(page, 'Leaderboard');
    await waitForScenes(page, ['play', 'board']);
    for (const [i, other] of NAMES.entries()) {
      await clickButton(page, other);
      await expect.poll(() => texts(page)).toContain(`LEADERBOARD - ${i + 1}. ${other}`);
      await clickButton(page, 'All time');
      await expect.poll(async () => (await texts(page)).filter((text) => text === 'DEMO')).toHaveLength(3);
      expect((await texts(page)).includes('MAPFAN'), other).toBe(other === name);
    }
    expect(errors).toEqual([]);
  });
}

test('one click on a selected level starts it, and Play again keeps it', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await pickLevel(page, 'timing');
  await clickButton(page, 'level timing');
  await expect.poll(() => tick(page)).toBeGreaterThan(0);
  await loseRun(page);
  await clickButton(page, 'Skip');
  await waitForScenes(page, ['play', 'board']);
  await clickButton(page, 'Play again');
  await waitForScenes(page, ['play']);
  expect(await levelId(page)).toBe('timing');
  expect(errors).toEqual([]);
});

test('the leaderboard starts the level it shows, and nothing of the old level remains', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await pickLevel(page, 'first-steps');
  const before = await objects(page);
  for (const id of ['crossfire', 'two-places', 'first-steps', 'timing']) {
    await clickButton(page, `level ${id}`);
    await expect.poll(() => levelId(page)).toBe(id);
  }
  await clickButton(page, 'level first-steps');
  await expect.poll(() => levelId(page)).toBe('first-steps');
  expect(await objects(page)).toBe(before);

  await clickButton(page, 'level crossfire');
  await expect.poll(() => levelId(page)).toBe('crossfire');
  await startByClick(page);
  const playing = await objects(page);
  // A whole run, so that there is something that could be left over.
  await loseRun(page);
  expect(await page.evaluate(() => window.__fiveOfMe!.run.recordings.length)).toBeGreaterThan(0);
  await clickButton(page, 'Skip');
  await waitForScenes(page, ['play', 'board']);
  await clickButton(page, 'Timing');
  await expect.poll(() => texts(page)).toContain('LEADERBOARD - 5. Timing');
  await clickButton(page, 'Play');
  await waitForScenes(page, ['play']);
  expect(await levelId(page)).toBe('timing');
  await clickButton(page, 'pause');
  await waitForScenes(page, ['play', 'pause']);
  await clickButton(page, 'Levels');
  await waitForScenes(page, ['play', 'levels']);
  await clickButton(page, 'level crossfire');
  await expect.poll(() => levelId(page)).toBe('crossfire');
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
