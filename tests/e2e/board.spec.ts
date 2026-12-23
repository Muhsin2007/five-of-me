import { expect, test, type Page } from '@playwright/test';
import { clickButton, loseRun, open, texts, toPage, waitForScenes, watchErrors } from './game';

test.describe.configure({ timeout: 120_000 });

async function startByClick(page: Page): Promise<void> {
  const at = await toPage(page, { x: 800, y: 300 });
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => page.evaluate(() => window.__fiveOfMe!.run.sim.tick)).toBeGreaterThan(0);
}

async function typeNick(page: Page, nick: string): Promise<void> {
  for (const char of nick) await clickButton(page, char);
}

/** Watches the running replay to its end. Returns its text and its numbers. */
async function watchToTheEnd(page: Page): Promise<{ texts: string[]; won: boolean; tick: number; best: number[] }> {
  await waitForScenes(page, ['play', 'replay']);
  await page.waitForFunction(() => window.__fiveOfMe!.replay?.finished === true, undefined, { timeout: 30_000 });
  return page.evaluate(() => {
    const { replay, texts: shown } = window.__fiveOfMe!;
    const { sim, bestKills, bestCapture } = replay!;
    return { texts: shown, won: sim.outcome === 'won', tick: sim.tick, best: [bestKills, bestCapture] };
  });
}

test('a run gets a nick, stays on the board after a reload, and its replay ends the same', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await startByClick(page);
  await loseRun(page);

  const [result, place] = await texts(page);
  expect(result).toMatch(/^Lost - \d\/5 guards, \d+% captured$/);
  expect(place).toBe('You are #1 of 1 today');

  // A nick from the blocklist is refused.
  await typeNick(page, 'KKK');
  await clickButton(page, 'Save');
  await expect.poll(() => texts(page)).toContain('Please pick another nick');
  await typeNick(page, 'Z7');
  await clickButton(page, 'Save');
  // Two characters are not enough: nothing happens.
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'results']);
  await typeNick(page, 'Q');
  await clickButton(page, 'Save');

  await waitForScenes(page, ['play', 'board']);
  const board = await texts(page);
  expect(board).toEqual(expect.arrayContaining(['#1', 'Z7Q', result, 'Play again', 'Watch replay']));
  expect(board.join()).not.toContain('Storage is unavailable');
  expect(board).not.toContain('DEMO');

  await page.reload();
  await waitForScenes(page, ['play']);
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  await expect.poll(() => texts(page)).toEqual(expect.arrayContaining(['#1', 'Z7Q', result]));

  const stored = await page.evaluate(() => {
    const { board: all } = window.__fiveOfMe!;
    const mine = all.runs('three-lanes').filter((run) => run.source === 'player');
    return mine.map(({ won, kills, captureTicks }) => ({ won, best: [kills, captureTicks] }));
  });
  expect(stored).toHaveLength(1);
  await clickButton(page, 'row Z7Q');
  const end = await watchToTheEnd(page);
  expect(end).toMatchObject(stored[0]!);
  expect(end.texts).toContain(result);
  await waitForScenes(page, ['play', 'board']);
  expect(errors).toEqual([]);
});

test('Play again leaves nothing of the previous run', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await startByClick(page);
  await loseRun(page);
  const old = await page.evaluateHandle(() => window.__fiveOfMe!.run);
  await clickButton(page, 'Skip');
  await waitForScenes(page, ['play', 'board']);
  expect(await texts(page)).toContain('YOU');

  // A replay in between must not touch the next run either. A click skips it.
  await clickButton(page, 'Watch replay');
  await waitForScenes(page, ['play', 'replay']);
  const centre = await toPage(page, { x: 800, y: 450 });
  await page.mouse.click(centre.x, centre.y);
  await waitForScenes(page, ['play', 'board']);

  await clickButton(page, 'Play again');
  await waitForScenes(page, ['play']);
  await page.waitForFunction((previous) => window.__fiveOfMe!.run !== previous, old);
  const fresh = await page.evaluate(() => {
    const { run, replay } = window.__fiveOfMe!;
    const { round, recordings, current, finished, bestKills, bestCapture, sim } = run;
    return {
      round, recordings: recordings.length, finished, bestKills, bestCapture, replay,
      members: sim.members.length,
      inputsMatchTicks: current.length === sim.tick,
      startedOver: sim.tick < 60,
      // The click on the button is not a shot, and the character waits for the mouse.
      quiet: current.every((i) => !i.fire && i.x === 110 && i.y === 450),
    };
  });
  expect(fresh).toEqual({
    round: 1, recordings: 0, finished: false, bestKills: 0, bestCapture: 0, replay: null,
    members: 1, inputsMatchTicks: true, startedOver: true, quiet: true,
  });

  // The second run asks for a nick from scratch and counts the first one.
  await loseRun(page);
  expect(await texts(page)).toEqual(expect.arrayContaining(['You are #2 of 2 today']));
  await clickButton(page, 'Save');
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'results']);
  expect(errors).toEqual([]);
});

test('demo runs are labelled, not numbered, and replay to the result on the board', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  // Nobody has played today, so the board opens on "All time".
  const board = await texts(page);
  expect(board.filter((text) => text === 'DEMO')).toHaveLength(5);
  expect(board.filter((text) => text.startsWith('#'))).toEqual([]);

  const first = await page.evaluate(() => {
    const run = window.__fiveOfMe!.board.runs('three-lanes').find((r) => r.nick === 'BT1')!;
    return { won: run.won, tick: run.timeTicks, best: [run.kills, run.captureTicks] };
  });
  expect(first.won).toBe(true);
  await clickButton(page, 'row BT1');
  const end = await watchToTheEnd(page);
  expect(end).toMatchObject(first);
  expect(board).toContain(end.texts.find((text) => text.includes(' of me - ')));

  await waitForScenes(page, ['play', 'board']);
  await clickButton(page, 'Today');
  await expect.poll(() => texts(page)).toContain('No runs yet today. Be the first!');
  expect(errors).toEqual([]);
});

test('without storage the game says so and keeps the run in memory', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => { throw new DOMException('Blocked for this test', 'SecurityError'); };
  });
  const errors = watchErrors(page);
  await open(page);
  await startByClick(page);
  await loseRun(page);
  await clickButton(page, 'Skip');
  await waitForScenes(page, ['play', 'board']);
  await expect.poll(async () => (await texts(page)).join()).toContain('Storage is unavailable');
  expect(await texts(page)).toEqual(expect.arrayContaining(['#1', 'YOU']));
  expect(errors).toEqual([]);
});

test('a run that does not match its inputs is not saved', async ({ page }) => {
  await open(page);
  await startByClick(page);
  await page.evaluate(() => { window.__fiveOfMe!.run.bestKills = 5; });
  await loseRun(page);
  expect(await texts(page)).toContain('This run could not be verified, so it was not saved.');
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  const saved = await page.evaluate(() =>
    window.__fiveOfMe!.board.runs('three-lanes').filter((run) => run.source === 'player').length);
  expect(saved).toBe(0);
});

test('leftover clicks and double clicks do not reach the next screen', async ({ page }) => {
  await open(page);
  await startByClick(page);
  // Keep clicking where "Skip" is going to appear, like a player who is still shooting.
  const skip = await toPage(page, { x: 620, y: 825 });
  await page.evaluate(() => {
    const seen = window as unknown as { early?: string[] };
    const watch = (): void => {
      if (window.__fiveOfMe!.scenes.includes('results')) {
        // The screen has just opened: click at once, inside the page, without any delay from the test.
        const canvas = document.querySelector('canvas')!;
        const box = canvas.getBoundingClientRect();
        const at = { clientX: box.x + (620 / 1600) * box.width, clientY: box.y + (825 / 900) * box.height };
        const send = (type: string, buttons: number): void => {
          canvas.dispatchEvent(new MouseEvent(type, { ...at, button: 0, buttons, bubbles: true, cancelable: true }));
        };
        send('mousemove', 0);
        setTimeout(() => send('mousedown', 1), 60);
        setTimeout(() => send('mouseup', 0), 120);
        setTimeout(() => { seen.early = window.__fiveOfMe!.scenes; }, 350);
      } else {
        requestAnimationFrame(watch);
      }
    };
    watch();
  });
  await loseRun(page);
  expect(await page.evaluate(() => (window as unknown as { early?: string[] }).early)).toEqual(['play', 'results']);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'results']);

  // "Watch replay" appears under "Skip", so a double click must stop at the board.
  await page.mouse.move(skip.x, skip.y);
  await page.mouse.dblclick(skip.x, skip.y, { delay: 40 });
  await waitForScenes(page, ['play', 'board']);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'board']);

  // The second click on a row must not skip the replay that the first one opened.
  const row = await toPage(page, await page.evaluate(() => window.__fiveOfMe!.buttons['row YOU']!));
  await page.mouse.dblclick(row.x, row.y, { delay: 40 });
  await waitForScenes(page, ['play', 'replay']);
});
