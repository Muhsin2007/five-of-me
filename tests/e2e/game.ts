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

export async function open(page: Page): Promise<void> {
  await page.goto('/');
  await waitForScenes(page, ['play']);
}

export async function waitForScenes(page: Page, scenes: string[]): Promise<void> {
  await expect.poll(() => page.evaluate(() => window.__fiveOfMe?.scenes), { timeout: 15_000 }).toEqual(scenes);
  // A menu ignores clicks for 400 ms after its first picture.
  if (scenes.length > 1) await page.waitForTimeout(600);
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
 * Loses a whole run quickly: every member walks into the sight of the first
 * guard. The run must have been started already. Ends on the results screen.
 */
export async function loseRun(page: Page): Promise<void> {
  await moveTo(page, 590, 320);
  await moveTo(page, 600, 330);
  await expect.poll(() => page.evaluate(() => window.__fiveOfMe!.run.finished), { timeout: 60_000 }).toBe(true);
  await waitForScenes(page, ['play', 'results']);
}
