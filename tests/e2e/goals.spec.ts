import { expect, test, type Page } from '@playwright/test';
import {
  clickButton, die, levelId, open, openNick, phase, pickLevel, scenes, startByClick, texts, tick, waitForScenes, watchErrors, winLevel,
} from './game';

/** Reasons to play again: restart, stars, races, titles and the level of the day. */

const LIMIT = 1000;

/**
 * Milliseconds until a new run has started, measured inside the page from the input to the first tick. `act`
 * causes exactly one input.
 */
async function timeToRestart(page: Page, act: () => Promise<void>): Promise<number> {
  await page.evaluate(() => {
    const own = window as unknown as { restart: Promise<number> };
    const before = window.__fiveOfMe!.run;
    own.restart = new Promise((resolve) => {
      let from = 0;
      const start = (): void => { from ||= performance.now(); };
      window.addEventListener('keydown', start, { capture: true, once: true });
      window.addEventListener('mousedown', start, { capture: true, once: true });
      const look = (): void => {
        const { run, scenes: open } = window.__fiveOfMe!;
        const started = run !== before && run.round === 1 && run.sim.tick > 0 && open.join() === 'play';
        if (from && started) resolve(performance.now() - from);
        else requestAnimationFrame(look);
      };
      look();
    });
  });
  await act();
  return page.evaluate(() => (window as unknown as { restart: Promise<number> }).restart);
}

/** Loses quickly. The clock runs at its normal speed again afterwards. */
async function dieQuickly(page: Page): Promise<void> {
  await page.evaluate(() => { window.__fiveOfMe!.speed = 4; });
  await die(page);
  await page.evaluate(() => { window.__fiveOfMe!.speed = 1; });
}

test('R or one click starts a new run within a second from every screen of a run', async ({ page }) => {
  const errors = watchErrors(page);
  const times: Record<string, number> = {};
  const pressR = (): Promise<void> => page.keyboard.press('r');
  await open(page);
  await pickLevel(page, 'first-steps');
  await startByClick(page);
  times['R in the level'] = await timeToRestart(page, pressR);

  await page.keyboard.press('Escape');
  await waitForScenes(page, ['play', 'pause']);
  times['R in the pause'] = await timeToRestart(page, pressR);

  await dieQuickly(page);
  times['R after a loss'] = await timeToRestart(page, pressR);
  await dieQuickly(page);
  times['Play again after a loss'] = await timeToRestart(page, () => clickButton(page, 'Play again'));
  await dieQuickly(page);
  await clickButton(page, 'Continue');
  await waitForScenes(page, ['play', 'results']);
  times['R on the results'] = await timeToRestart(page, pressR);
  await dieQuickly(page);
  await clickButton(page, 'Continue');
  await waitForScenes(page, ['play', 'results']);
  times['Play again on the results'] = await timeToRestart(page, () => clickButton(page, 'Play again'));

  console.log(Object.entries(times).map(([name, ms]) => `${name}: ${Math.round(ms)} ms`).join(', '));
  for (const [name, ms] of Object.entries(times)) expect(ms, name).toBeLessThan(LIMIT);
  expect(errors).toEqual([]);
});

test('on the screen that asks for a name, R is a letter', async ({ page }) => {
  await open(page);
  await winLevel(page);
  await openNick(page);
  await page.keyboard.type('Ro');
  expect(await scenes(page)).toEqual(['play', 'nick']);
  await page.keyboard.press('Enter');
  await waitForScenes(page, ['play', 'board']);
  expect(await page.evaluate(() => window.__fiveOfMe!.board.played.map((run) => run.nick))).toEqual(['RO']);
});

test('a win earns stars and a title, and the level screen shows both', async ({ page }) => {
  await open(page);
  await winLevel(page);
  const shown = await texts(page);
  expect(shown.filter((text) => text.startsWith('New title: '))).toHaveLength(1);
  const earned = await page.evaluate(() => window.__fiveOfMe!.progress.titles['first-steps']);
  expect(earned?.length).toBeGreaterThan(0);

  // The same win again is nothing new.
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
  await pickLevel(page, 'first-steps');
  expect((await texts(page)).filter((text) => text === 'Earned')).toHaveLength(earned!.length);
  await winLevel(page);
  expect((await texts(page)).filter((text) => text.startsWith('New title: '))).toEqual([]);
});

test('the own best run can be raced after a win, and the next plain run is alone again', async ({ page }) => {
  await open(page);
  await pickLevel(page, 'first-steps');
  await winLevel(page);
  await clickButton(page, 'Race my best');
  await waitForScenes(page, ['play']);
  await expect.poll(() => tick(page)).toBeGreaterThan(0);
  expect((await texts(page)).filter((text) => /^To beat: .*, your best$/.test(text))).toHaveLength(1);
  // Leaving the results has saved the run, and the progress knows which one it is.
  const [own, saved] = await page.evaluate(() => {
    const { progress, board } = window.__fiveOfMe!;
    return [progress.own['first-steps'], board.played.map((run) => run.id)];
  });
  expect(saved).toEqual([own]);
  await page.keyboard.press('Escape');
  await waitForScenes(page, ['play', 'pause']);
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);

  await pickLevel(page, 'first-steps');
  await startByClick(page);
  expect((await texts(page)).filter((text) => text.startsWith('To beat: '))).toEqual([]);
});

test('the level of the day is open to everybody and has a list of its own', async ({ page }) => {
  // On this date the level is one that a new player has not reached.
  const date = await firstLockedDay(page);
  await page.clock.setFixedTime(date);
  await open(page);
  await clickButton(page, "Today's level");
  await waitForScenes(page, ['play']);
  await expect.poll(() => phase(page)).toBe('playing');
  const level = await levelId(page);
  expect(level).not.toBe('first-steps');
  await dieQuickly(page);
  await clickButton(page, 'Continue');
  await waitForScenes(page, ['play', 'results']);
  expect(await texts(page)).toContain("1st of 1 on today's level");
  expect(await page.evaluate(() => window.__fiveOfMe!.progress.won)).toBe(0);
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  expect((await texts(page)).filter((text) => text === 'YOU')).toHaveLength(1);
  const day = await page.evaluate(() => window.__fiveOfMe!.board.played[0]!.day);
  expect(day).toMatch(/^\d{4}-\d\d-\d\d$/);
});

/** A day whose level is not the first one. */
async function firstLockedDay(page: Page): Promise<Date> {
  await page.goto('/');
  const time = await page.evaluate(async () => {
    const { dayOf, levelOfDay } = await import('/src/goals/day.ts' as string) as typeof import('../../src/goals/day');
    let at = new Date(2026, 11, 25, 12).getTime();
    while (levelOfDay(dayOf(at)).id === 'first-steps') at += 24 * 60 * 60 * 1000;
    return at;
  });
  return new Date(time);
}
