import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  clickButton, levelId, open, phase, scenes, skipIntro, stayAwake, texts, toPage,
  waitForScenes, watchErrors, winLevel,
} from './game';

/** Keeps what the game copies, because not every browser lets a test read the clipboard. */
async function catchCopies(page: Page): Promise<() => Promise<string | undefined>> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: (text: string) => { (window as { copied?: string }).copied = text; return Promise.resolve(); },
    } });
  });
  return () => page.evaluate(() => (window as { copied?: string }).copied);
}

/** The slowest recorded win on a level that is still locked for a new player, sent by KAI. */
function linkOfKai(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const { packLink } = await import('/src/share/link.ts' as string) as typeof import('../../src/share/link');
    const wins = window.__fiveOfMe!.board.runs('shield-wall').filter((run) => run.won);
    const slowest = wins.sort((a, b) => b.members - a.members || b.timeTicks - a.timeTicks)[0]!;
    return packLink({ ...slowest, nick: 'KAI' });
  });
}

/** Opens a link like somebody who has just received it. */
async function openLink(page: Page, hash: string): Promise<void> {
  await page.goto('about:blank');
  await page.goto(`/${hash}`);
  await expect.poll(async () => (await scenes(page))?.at(-1), { timeout: 30_000 }).toMatch(/^(intro|invite)$/);
  await waitForScenes(page, ['play', 'invite']);
  await stayAwake(page);
}

test('a win can be sent to a friend, who sees who won and how', async ({ page }) => {
  const errors = watchErrors(page);
  const copied = await catchCopies(page);
  await open(page);
  await winLevel(page);
  await clickButton(page, 'Challenge a friend');
  await waitForScenes(page, ['play', 'share']);
  // Nobody has saved a name yet.
  expect(await texts(page)).toContainEqual(expect.stringMatching(/^Your friend won First Steps with \d of me in \d+\.\d\d s$/));
  await clickButton(page, 'Name');
  await waitForScenes(page, ['play', 'nick']);
  // The buttons with one letter have no remark, not even a shortened one.
  expect((await texts(page)).filter((text) => text.includes('...'))).toEqual([]);
  await page.keyboard.type('KAI');
  await clickButton(page, 'Save');
  await waitForScenes(page, ['play', 'share']);
  const sentence = (await texts(page)).find((text) => text.startsWith('KAI won First Steps with '))!;
  expect(sentence).toBeTruthy();
  await clickButton(page, 'Copy link');
  await expect.poll(() => texts(page)).toContain('Link copied');
  const link = (await copied())!;
  expect(link.startsWith(`${new URL(page.url()).origin}/#run=`)).toBe(true);
  expect(link.length).toBeLessThan(4000);

  // The nick was saved together with the run, so the results do not ask for it again.
  await clickButton(page, 'Back');
  await waitForScenes(page, ['play', 'results']);
  expect(await texts(page)).not.toContain('Save my name');

  await openLink(page, new URL(link).hash);
  expect(await texts(page)).toContain(sentence);
  expect(new URL(page.url()).hash).toBe('');
  expect(errors).toEqual([]);
});

test('a friend can play a locked level, and the run of the sender stays off the leaderboard', async ({ page }) => {
  await open(page);
  const link = await linkOfKai(page);
  await openLink(page, link);
  await autopilotWinsOn(page, 'shield-wall');
  await clickButton(page, 'Accept');
  // A shield is new for this player, so it is introduced first.
  await waitForScenes(page, ['play', 'meet']);
  const at = await toPage(page, { x: 500, y: 300 });
  await page.mouse.click(at.x, at.y);
  await waitForScenes(page, ['play']);
  await expect.poll(() => phase(page)).toBe('playing');
  expect(await levelId(page)).toBe('shield-wall');
  expect(await texts(page)).toContainEqual(expect.stringMatching(/^To beat: .*, KAI$/));
  await page.evaluate(() => { window.__fiveOfMe!.speed = 8; });
  await waitForScenes(page, ['play', 'replay']);
  await page.mouse.click(at.x, at.y);
  await waitForScenes(page, ['play', 'results']);
  expect(await texts(page)).toContainEqual(expect.stringMatching(/^You beat KAI (by \d+\.\d\d s|with \d against \d)$/));

  await clickButton(page, 'Leaderboard');
  await waitForScenes(page, ['play', 'board']);
  const { nicks, won } = await page.evaluate(() => {
    const { board, progress } = window.__fiveOfMe!;
    return { nicks: board.played.map((run) => run.nick), won: progress.won };
  });
  expect(nicks).toEqual(['YOU']);
  // The Challenge has not moved.
  expect(won).toBe(0);
});

test('a damaged link leads to the menu with one sentence', async ({ page }) => {
  await open(page);
  const link = await linkOfKai(page);
  for (const damaged of ['#run=', `${link.slice(0, 40)}x${link.slice(41, -5)}`]) {
    await openLink(page, damaged);
    expect(await texts(page)).toEqual(expect.arrayContaining(['This link is damaged or belongs to another version of the game.']));
    expect(await page.evaluate(() => Object.keys(window.__fiveOfMe!.buttons))).toEqual(['Main menu']);
    expect(new URL(page.url()).hash).toBe('');
  }
  await clickButton(page, 'Main menu');
  await waitForScenes(page, ['play', 'menu']);
});

test('a link that is pasted into the tab of the running game works too', async ({ page }) => {
  await open(page);
  const link = await linkOfKai(page);
  await Promise.all([page.waitForEvent('load'), page.evaluate((hash) => { location.hash = hash; }, link)]);
  await waitForScenes(page, ['play', 'invite']);
  expect(await texts(page)).toContainEqual(expect.stringMatching(/^KAI won Shield Wall with /));
});

test('the picture is a PNG of 1200 x 630, with a nick of any length', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('five-of-me.nick', 'W'.repeat(300)));
  await open(page);
  await winLevel(page);
  await clickButton(page, 'Challenge a friend');
  await waitForScenes(page, ['play', 'share']);
  const [download] = await Promise.all([page.waitForEvent('download'), clickButton(page, 'Save picture')]);
  expect(download.suggestedFilename()).toBe('five-of-me.png');
  const png = await readFile(await download.path());
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  await expect.poll(() => texts(page)).toContain('Picture saved');

  // Every text keeps the same distance from the map: the strip between them is empty.
  const clean = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const g = canvas.getContext('2d')!;
    g.drawImage(image, 0, 0);
    const strip = g.getImageData(420, 0, 20, 630).data;
    return strip.every((value, i) => value === strip[i % 4]);
  }, png.toString('base64'));
  expect(clean).toBe(true);
});

test('a run that is too long for a link still has its picture', async ({ page }) => {
  await open(page);
  await winLevel(page);
  await page.evaluate(() => { window.btoa = () => 'A'.repeat(4001); });
  await clickButton(page, 'Challenge a friend');
  await waitForScenes(page, ['play', 'share']);
  expect((await texts(page)).join(' ')).toContain('This run is too long for a link.');
  await clickButton(page, 'Copy link');
  expect((await texts(page)).join(' ')).not.toContain('Link copied');
  await Promise.all([page.waitForEvent('download'), clickButton(page, 'Save picture')]);
});

test('at a booth a win cannot be sent or saved, because visitors do not own the computer', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('five-of-me.booth-mode', 'on'));
  await open(page);
  await winLevel(page);
  expect(await texts(page)).toContain('Play again');
  expect(await texts(page)).not.toContain('Challenge a friend');
});

test('without a link the page opens as always', async ({ page }) => {
  await page.goto('/#about');
  await skipIntro(page);
  expect(new URL(page.url()).hash).toBe('#about');
});

/** The autopilot reads the selected level, which is another one until the challenge is accepted. */
async function autopilotWinsOn(page: Page, id: string): Promise<void> {
  await page.evaluate(async (mapId) => {
    const game = window.__fiveOfMe!;
    const { decodeRun } = await import('/src/board/record.ts' as string) as typeof import('../../src/board/record');
    const best = game.board.runs(mapId).find((run) => run.source === 'demo' && run.won)!;
    const rounds = decodeRun(best);
    game.autopilot = (run) => (run.map.id === mapId ? rounds[run.round - 1]?.[run.sim.tick] ?? null : null);
  }, id);
}
