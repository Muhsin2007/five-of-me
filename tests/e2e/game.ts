import { expect, type Page } from '@playwright/test';
import type {} from '../../src/main';

/** Helpers for driving the real game with the mouse. */

/** Collects everything the page complains about. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console error: ${message.text()}`);
  });
  return errors;
}

/** Opens the page and skips the intro with a click. Ends on the main menu. */
export async function open(page: Page): Promise<void> {
  await page.goto('/');
  await skipIntro(page);
}

export async function skipIntro(page: Page): Promise<void> {
  // A busy browser may answer so late that the intro has already ended by itself.
  await expect.poll(async () => (await scenes(page))?.at(-1), { timeout: 30_000 }).toMatch(/^(intro|menu)$/);
  const at = await toPage(page, { x: 60, y: 60 });
  // The first click may land before the intro listens.
  await expect(async () => {
    if ((await scenes(page))?.includes('intro')) await page.mouse.click(at.x, at.y);
    expect(await scenes(page)).toEqual(['play', 'menu']);
  }).toPass();
  await stayAwake(page);
}

/**
 * A visitor who never stops touching the mouse. Tests often watch for longer
 * than the game waits for an input, above all on a slow computer.
 */
export async function stayAwake(page: Page): Promise<void> {
  await page.evaluate(() => {
    const own = window as unknown as { awake?: number };
    own.awake ??= window.setInterval(() => window.__fiveOfMe?.touch(), 500);
  });
}

/** The visitor walks away now. */
export async function walkAway(page: Page): Promise<void> {
  await page.evaluate(() => {
    const own = window as unknown as { awake?: number | undefined; leftAt?: number };
    clearInterval(own.awake);
    own.awake = undefined;
    window.__fiveOfMe!.touch();
    own.leftAt = performance.now();
  });
}

export function scenes(page: Page): Promise<string[] | undefined> {
  return page.evaluate(() => window.__fiveOfMe?.scenes);
}

export async function waitForScenes(page: Page, expected: string[]): Promise<void> {
  await expect.poll(() => scenes(page), { timeout: 15_000 }).toEqual(expected);
  // A menu ignores clicks for 400 ms after its first picture.
  if (expected.length > 1) await page.waitForTimeout(600);
}

/** From map units to page pixels. */
export async function toPage(page: Page, at: { x: number; y: number }): Promise<{ x: number; y: number }> {
  const box = (await page.locator('canvas').boundingBox())!;
  return { x: box.x + (at.x * box.width) / 1600, y: box.y + (at.y * box.height) / 900 };
}

export async function moveTo(page: Page, x: number, y: number): Promise<void> {
  const at = await toPage(page, { x, y });
  await page.mouse.move(at.x, at.y);
}

/** From the main menu to a level through the level screen, where nothing is locked. Does not start it. */
export async function pickLevel(page: Page, id: string): Promise<void> {
  await clickButton(page, 'Levels');
  await waitForScenes(page, ['play', 'levels']);
  // A click on the selected level would start it.
  if (await levelId(page) !== id) await clickButton(page, `level ${id}`);
  await expect.poll(() => levelId(page)).toBe(id);
}

export function levelId(page: Page): Promise<string> {
  return page.evaluate(() => window.__fiveOfMe!.run.map.id);
}

/** Wins the selected level with a recording of the bot. Ends on the results screen. */
export async function winLevel(page: Page): Promise<void> {
  await autopilotWins(page);
  await page.evaluate(() => { window.__fiveOfMe!.speed = 8; });
  await startByClick(page);
  await waitForScenes(page, ['play', 'replay']);
  const at = await toPage(page, { x: 500, y: 300 });
  await page.mouse.click(at.x, at.y);
  await waitForScenes(page, ['play', 'results']);
  // The next run belongs to the mouse again.
  await page.evaluate(() => {
    window.__fiveOfMe!.autopilot = null;
    window.__fiveOfMe!.speed = 1;
  });
}

/** One click on Play in the menu or on the level screen. An enemy may be introduced first. */
export async function startByClick(page: Page): Promise<void> {
  await stayAwake(page);
  await clickButton(page, 'Play');
  await waitForScenes(page, ['play']);
  await expect.poll(() => tick(page)).toBeGreaterThan(0);
}

export function tick(page: Page): Promise<number> {
  return page.evaluate(() => window.__fiveOfMe!.run.sim.tick);
}

export function phase(page: Page): Promise<string> {
  return page.evaluate(() => window.__fiveOfMe!.phase);
}

/** Clicks a button of the topmost screen once it is there. */
export async function clickButton(page: Page, name: string): Promise<void> {
  await expect.poll(() => page.evaluate((n) => n in window.__fiveOfMe!.buttons, name), { message: name }).toBe(true);
  const at = await toPage(page, await page.evaluate((n) => window.__fiveOfMe!.buttons[n]!, name));
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  // A real click spans at least one frame.
  await page.waitForTimeout(50);
  await page.mouse.up();
}

export function texts(page: Page): Promise<string[]> {
  return page.evaluate(() => window.__fiveOfMe!.texts);
}

/**
 * Places in the sight of a guard, where all five members die quickly. Guards
 * walk, so a place must work for every delay at the start, not just for one.
 */
export const DANGER: Record<string, { x: number; y: number }> = {
  'first-steps': { x: 700, y: 650 },
  'three-lanes': { x: 700, y: 550 },
  crossfire: { x: 450, y: 300 },
  'shield-wall': { x: 600, y: 450 },
  timing: { x: 700, y: 650 },
  'long-shot': { x: 400, y: 250 },
  alarm: { x: 1200, y: 700 },
  'full-house': { x: 1000, y: 600 },
  'two-places': { x: 550, y: 600 },
};

/**
 * Loses a whole run quickly: every member walks into the sight of a guard. The
 * run must have been started already. Ends on the first screen after it, which
 * is 'loss', or 'results' for a run that may not be saved.
 */
export async function die(page: Page, first: 'loss' | 'results' = 'loss'): Promise<void> {
  const { x, y } = DANGER[await page.evaluate(() => window.__fiveOfMe!.run.map.id)]!;
  await moveTo(page, x - 10, y - 10);
  await moveTo(page, x, y);
  await expect.poll(() => page.evaluate(() => window.__fiveOfMe!.run.finished), { timeout: 60_000 }).toBe(true);
  await waitForScenes(page, ['play', first]);
}

/** The same, and on to the results screen. */
export async function loseRun(page: Page): Promise<void> {
  await die(page);
  await clickButton(page, 'Continue');
  await waitForScenes(page, ['play', 'results']);
}

/** From the results to the screen that asks for a name. */
export async function openNick(page: Page): Promise<void> {
  await clickButton(page, 'Save my name');
  await waitForScenes(page, ['play', 'nick']);
}

/** Lets the inputs of a demo win play the selected map. Start the run after this. */
export async function autopilotWins(page: Page): Promise<{ timeTicks: number; members: number }> {
  return page.evaluate(async () => {
    const game = window.__fiveOfMe!;
    const { decodeRun } = await import('/src/board/record.ts' as string) as typeof import('../../src/board/record');
    const best = game.board.runs(game.run.map.id).find((run) => run.source === 'demo' && run.won)!;
    const rounds = decodeRun(best);
    game.autopilot = (run) => rounds[run.round - 1]?.[run.sim.tick] ?? null;
    return { timeTicks: best.timeTicks, members: best.members };
  });
}
