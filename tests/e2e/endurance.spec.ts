import { expect, test } from '@playwright/test';
import { DANGER, autopilotWins, clickButton, open, phase, pickLevel, scenes, startByClick, texts, tick, toPage, waitForScenes, watchErrors } from './game';

const RUNS = 50;
const LEVELS = Object.keys(DANGER);

test(`${RUNS} runs in a row on nine levels leave no errors, no leftovers and no growing memory`, async ({ page, browserName }) => {
  // About 4.5 minutes in WebKit, and more than 5 when a laptop runs on battery. Speed is not what is tested here.
  test.setTimeout(480_000);
  const errors = watchErrors(page);
  await open(page);
  // Time runs faster, which only development builds can do. The ticks are the same.
  await page.evaluate(() => { window.__fiveOfMe!.speed = 16; });

  /** Bytes in use after a garbage collection. Only Chromium tells. */
  const memory = async (): Promise<number | null> => {
    if (browserName !== 'chromium') return null;
    const session = await page.context().newCDPSession(page);
    await session.send('HeapProfiler.collectGarbage');
    const { usedSize } = await session.send('Runtime.getHeapUsage');
    await session.detach();
    return usedSize;
  };
  const state = (): Promise<{ objects: number; played: number }> => page.evaluate(() => {
    const { objects, board } = window.__fiveOfMe!;
    return { objects, played: board.played.length };
  });

  const count = { won: 0, lost: 0, abandoned: 0 };
  let start: { objects: number; memory: number | null } | null = null;
  for (let i = 0; i < RUNS; i++) {
    const kind = i % 5 === 3 ? 'abandoned' : i % 10 === 5 ? 'won' : 'lost';
    const level = LEVELS[i % LEVELS.length]!;
    await pickLevel(page, level);
    if (kind === 'won') await autopilotWins(page);
    else await page.evaluate((to) => { window.__fiveOfMe!.autopilot = () => ({ ...to, fire: false }); }, DANGER[level]!);
    await startByClick(page);
    expect(await page.evaluate(() => window.__fiveOfMe!.run.round), `run ${i}`).toBeLessThanOrEqual(5);

    if (kind === 'abandoned') {
      // Paused in the middle of whatever is happening.
      await page.evaluate(() => { window.__fiveOfMe!.autopilot = () => ({ x: 100, y: 450, fire: true }); });
      await page.keyboard.press('Escape');
      await waitForScenes(page, ['play', 'pause']);
    } else {
      await waitForScenes(page, ['play', kind === 'won' ? 'replay' : 'loss']);
      if (kind === 'won') {
        const at = await toPage(page, { x: 500, y: 300 });
        await page.mouse.click(at.x, at.y);
        await waitForScenes(page, ['play', 'results']);
      }
    }
    await clickButton(page, 'Main menu');
    await waitForScenes(page, ['play', 'menu']);
    count[kind]++;

    const now = await state();
    expect(now.played, `run ${i}`).toBe(count.won + count.lost);
    expect([await tick(page), await phase(page)], `run ${i}`).toEqual([0, 'idle']);
    expect(await page.evaluate(() => window.__fiveOfMe!.run.recordings.length)).toBe(0);
    // Everything has been shown once by then: later runs may not add anything.
    if (i === 9) start = { objects: now.objects, memory: await memory() };
    if (start) expect(Math.abs(now.objects - start.objects), `objects after run ${i}`).toBeLessThanOrEqual(12);
  }
  expect(count).toEqual({ won: 5, lost: 35, abandoned: 10 });
  const end = await memory();
  console.log(browserName, 'objects', start!.objects, '->', (await state()).objects, 'memory', start!.memory, '->', end);
  // The saved runs themselves need a few hundred kilobytes.
  if (end !== null) expect(end - start!.memory!).toBeLessThan(6_000_000);
  expect(await scenes(page)).toEqual(['play', 'menu']);
  expect(await texts(page)).toContain('Play');
  expect(errors).toEqual([]);
});
