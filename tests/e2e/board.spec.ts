import { expect, test, type Page } from '@playwright/test';
import { clickButton, die, loseRun, open, openNick, skipIntro, startByClick, texts, toPage, waitForScenes, watchErrors } from './game';

test.describe.configure({ timeout: 120_000 });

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

  const shown = await texts(page);
  const best = shown.find((text) => text.startsWith('Best round: '))!;
  expect(best).toMatch(/^Best round: \d of 3 guards, \d+% captured$/);
  expect(shown).toContain('1st of 1 today');
  const result = best.replace('Best round: ', 'Lost, ');
  await openNick(page);

  // A nick with a word from the blocklist is refused as soon as it is typed, and cannot be saved.
  await typeNick(page, 'Z7FUCK');
  await expect.poll(() => texts(page)).toContain('Please pick another name');
  await clickButton(page, 'Save');
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'nick']);
  for (let i = 0; i < 4; i++) await clickButton(page, 'Delete');
  await expect.poll(() => texts(page)).not.toContain('Please pick another name');
  await typeNick(page, 'QUICKFOX');
  await clickButton(page, 'Save');

  await waitForScenes(page, ['play', 'board']);
  const board = await texts(page);
  expect(board).toEqual(expect.arrayContaining(['1', 'Z7QUICKFOX', result, 'Play again', 'Watch replay']));
  expect(board.join()).not.toContain('Storage is unavailable');
  expect(board).not.toContain('Demo');

  await page.reload();
  await skipIntro(page);
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  await expect.poll(() => texts(page)).toEqual(expect.arrayContaining(['1', 'Z7QUICKFOX', result]));

  const stored = await page.evaluate(() => {
    const { board: all } = window.__fiveOfMe!;
    const mine = all.runs('first-steps').filter((run) => run.source === 'player');
    return mine.map(({ won, kills, captureTicks }) => ({ won, best: [kills, captureTicks] }));
  });
  expect(stored).toHaveLength(1);
  await clickButton(page, 'row Z7QUICKFOX');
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
  await clickButton(page, 'Leaderboard');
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
      quiet: current.every((i) => !i.fire && i.x === 120 && i.y === 450),
    };
  });
  expect(fresh).toEqual({
    round: 1, recordings: 0, finished: false, bestKills: 0, bestCapture: 0, replay: null,
    members: 1, inputsMatchTicks: true, startedOver: true, quiet: true,
  });

  // The second run asks for a nick from scratch and counts the first one.
  await loseRun(page);
  expect((await texts(page)).join()).toMatch(/(1st|2nd) of 2 today/);
  await openNick(page);
  await clickButton(page, 'Save');
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'nick']);
  expect(errors).toEqual([]);
});

test('demo runs are labelled, not numbered, and replay to the result on the board', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  // Nobody has played today, so the board opens on "All time".
  const board = await texts(page);
  expect(board.filter((text) => text === 'Demo')).toHaveLength(3);
  // One each for the tabs of the levels, and none for a place.
  expect(board.filter((text) => /^\d$/.test(text))).toHaveLength(9);

  const first = await page.evaluate(() => {
    const run = window.__fiveOfMe!.board.runs('first-steps').find((r) => r.nick === 'COMETBOT')!;
    return { won: run.won, tick: run.timeTicks, best: [run.kills, run.captureTicks] };
  });
  expect(first.won).toBe(true);
  await clickButton(page, 'row COMETBOT');
  const end = await watchToTheEnd(page);
  expect(end).toMatchObject(first);
  expect(board).toContain(end.texts.find((text) => text.includes(' of me, ')));

  await waitForScenes(page, ['play', 'board']);
  await clickButton(page, 'Today');
  await expect.poll(() => texts(page)).toContain('No runs yet today.');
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
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  await expect.poll(async () => (await texts(page)).join()).toContain('Storage is unavailable');
  expect(await texts(page)).toEqual(expect.arrayContaining(['1', 'YOU']));
  expect(errors).toEqual([]);
});

test('a run that does not match its inputs is not saved', async ({ page }) => {
  await open(page);
  await startByClick(page);
  await page.evaluate(() => { window.__fiveOfMe!.run.bestKills = 5; });
  await die(page, 'results');
  expect(await texts(page)).toContain('This run could not be verified, so it was not saved.');
  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  const saved = await page.evaluate(() =>
    window.__fiveOfMe!.board.runs('first-steps').filter((run) => run.source === 'player').length);
  expect(saved).toBe(0);
});

test('a very long nick can be typed on a keyboard, is kept whole and fits the screen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await startByClick(page);
  await loseRun(page);
  await openNick(page);
  const nick = 'WWWWWWWWWW'.repeat(12);
  await page.keyboard.type(`${nick}X-`.toLowerCase());
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Enter');
  await waitForScenes(page, ['play', 'board']);
  const saved = await page.evaluate(() =>
    window.__fiveOfMe!.board.runs('first-steps').filter((run) => run.source === 'player').map((run) => run.nick));
  expect(saved).toEqual([nick]);
  expect((await texts(page)).filter((text) => /^W+\.\.\.$/.test(text))).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('leftover clicks and double clicks do not reach the next screen', async ({ page }) => {
  await open(page);
  await startByClick(page);
  // Keep clicking where "Continue" is going to appear, like a player who is still shooting.
  await page.evaluate(() => {
    // Preparing the screen takes longer than the pause for clicks, as on a slow computer.
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function slow(this: CanvasRenderingContext2D, ...args) {
      if (args[0] === 'Nobody left') {
        CanvasRenderingContext2D.prototype.fillText = draw;
        const end = performance.now() + 600;
        while (performance.now() < end);
      }
      draw.apply(this, args);
    };
    const seen = window as unknown as { early?: number };
    /** Not after the first 300 ms, looked at right before pressing: moving the mouse may take a while. */
    const click = (since: number): void => {
      const canvas = document.querySelector('canvas')!;
      const box = canvas.getBoundingClientRect();
      const at = { clientX: box.x + (200 / 1600) * box.width, clientY: box.y + (643 / 900) * box.height };
      for (const [type, buttons] of [['mousemove', 0], ['mousedown', 1], ['mouseup', 0]] as const) {
        if (type === 'mousedown' && performance.now() - since > 300) return;
        canvas.dispatchEvent(new MouseEvent(type, { ...at, button: 0, buttons, bubbles: true, cancelable: true }));
      }
      seen.early = (seen.early ?? 0) + 1;
    };
    // Clicks on every frame of the first 300 ms, inside the page: a test that clicks from outside may be late.
    const clickOn = (since: number): void => {
      if (performance.now() - since > 300) return;
      click(since);
      requestAnimationFrame(() => clickOn(since));
    };
    const watch = (): void => {
      if (!window.__fiveOfMe!.scenes.includes('loss')) {
        requestAnimationFrame(watch);
        return;
      }
      // The first picture was just drawn. Now the page hangs for longer than the pause for clicks.
      const end = performance.now() + 600;
      while (performance.now() < end);
      // Counted from the start of the frame, as the game does: drawing it may take a while on a busy computer.
      requestAnimationFrame((frameStart) => clickOn(frameStart));
    };
    watch();
  });
  await die(page);
  expect(await page.evaluate(() => (window as unknown as { early?: number }).early)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'loss']);

  // "Leaderboard" appears under "Continue", so a double click must stop at the results.
  const button = async (name: string): Promise<{ x: number; y: number }> =>
    toPage(page, await page.evaluate((n) => window.__fiveOfMe!.buttons[n]!, name));
  const next = await button('Continue');
  await page.mouse.dblclick(next.x, next.y, { delay: 40 });
  await waitForScenes(page, ['play', 'results']);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'results']);

  // A key for the nick appears under "Save my name", so a double click must not type.
  const save = await button('Save my name');
  await page.mouse.dblclick(save.x, save.y, { delay: 40 });
  await waitForScenes(page, ['play', 'nick']);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'nick']);
  expect((await texts(page)).filter((text) => text.length > 1).sort()).toEqual(['Back', 'Delete', 'Save', 'Your name']);
  await clickButton(page, 'Back');
  await waitForScenes(page, ['play', 'results']);

  const skip = await button('Leaderboard');
  await page.mouse.move(skip.x, skip.y);
  await page.mouse.dblclick(skip.x, skip.y, { delay: 40 });
  await waitForScenes(page, ['play', 'board']);
  expect(await page.evaluate(() => window.__fiveOfMe!.scenes)).toEqual(['play', 'board']);

  // The second click on a row must not skip the replay that the first one opened.
  const row = await toPage(page, await page.evaluate(() => window.__fiveOfMe!.buttons['row YOU']!));
  await page.mouse.dblclick(row.x, row.y, { delay: 40 });
  await waitForScenes(page, ['play', 'replay']);
});
