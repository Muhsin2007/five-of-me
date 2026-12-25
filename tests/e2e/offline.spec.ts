import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { build, preview, type PreviewServer } from 'vite';
import { toPage } from './game';

/**
 * Uses the real production build, which has no test hook. So the mouse goes
 * where the buttons are known to be, and the stored runs tell what happened.
 */
test.describe.configure({ mode: 'serial', timeout: 120_000 });

let outDir: string;
let server: PreviewServer | null = null;
let url: string;

async function makeBuild(version: string): Promise<void> {
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  await build({
    mode: 'production',
    logLevel: 'error',
    build: { outDir, emptyOutDir: true },
    plugins: [{ name: 'version', transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'build', content: version } }] }],
  });
  process.env.NODE_ENV = before;
}

test.beforeAll(async ({ browserName }) => {
  const port = { chromium: 5191, firefox: 5192, webkit: 5193 }[browserName];
  outDir = join(import.meta.dirname, `../../node_modules/.cache/offline-${browserName}`);
  await makeBuild('1');
  server = await preview({ logLevel: 'error', build: { outDir }, preview: { port, strictPort: true, open: false } });
  url = `http://localhost:${port}/`;
});

test.afterAll(async () => {
  await stopServer();
});

async function stopServer(): Promise<void> {
  await server?.close();
  server = null;
}

const version = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => document.querySelector<HTMLMetaElement>('meta[name="build"]')?.content);

/** Waits until the page has everything it needs to work alone. */
async function install(page: Page): Promise<void> {
  await page.goto(url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    while (!navigator.serviceWorker.controller) await new Promise((done) => setTimeout(done, 50));
  });
}

const storedRuns = (page: Page): Promise<number> => page.evaluate(async () => {
  const { name } = (await indexedDB.databases()).find((db) => db.name?.includes('five-of-me')) ?? {};
  if (!name) return 0;
  const db = await new Promise<IDBDatabase>((done, fail) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => done(request.result);
    request.onerror = () => fail(request.error);
  });
  let count = 0;
  for (const store of db.objectStoreNames) {
    count += await new Promise<number>((done) => {
      const request = db.transaction(store).objectStore(store).count();
      request.onsuccess = () => done(request.result);
    });
  }
  db.close();
  return count;
});

async function click(page: Page, x: number, y: number): Promise<void> {
  const at = await toPage(page, { x, y });
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.waitForTimeout(50);
  await page.mouse.up();
}

test('a new version takes over at the next visit instead of getting stuck', async ({ page }) => {
  await install(page);
  expect(await version(page)).toBe('1');
  await makeBuild('2');
  // This visit still gets the old page at first. The menu then switches to the new one by itself.
  await page.reload();
  await expect.poll(() => version(page).catch(() => undefined), { timeout: 30_000 }).toBe('2');
  await page.reload();
  expect(await version(page)).toBe('2');
});

test('a whole run can be played and is saved while the server is gone', async ({ page }) => {
  const errors: string[] = [];
  await install(page);
  await stopServer();
  await expect(fetch(url)).rejects.toThrow();
  page.on('pageerror', (error) => errors.push(error.message));

  await page.reload();
  await expect(page.locator('canvas')).toBeVisible();
  expect(await storedRuns(page)).toBe(0);
  // The pictures come from the cache, the intro takes less than 2 s, then the menu is there.
  await page.waitForTimeout(4500);
  await click(page, 200, 425);
  const danger = await toPage(page, { x: 700, y: 650 });
  await expect(async () => {
    await page.mouse.move(danger.x, danger.y);
    await page.waitForTimeout(3000);
    // "Main menu" on the screen after a loss, which saves the run.
    await click(page, 200, 709);
    await page.waitForTimeout(300);
    expect(await storedRuns(page)).toBe(1);
  }).toPass({ timeout: 80_000 });
  await page.reload();
  await expect(page.locator('canvas')).toBeVisible();
  expect(await storedRuns(page)).toBe(1);

  // The run above would look the same without pictures. So every one is asked for, still without a server.
  const pictures = async (): Promise<string[]> => page.evaluate(() => performance.getEntriesByType('resource')
    .map(({ name }) => name).filter((name) => /assets\/.*\.(png|webp)$/.test(name)));
  await expect.poll(async () => (await pictures()).length, { timeout: 30_000 }).toBe(23);
  const sizes = await page.evaluate((urls) => Promise.all(urls.map(async (at) => {
    const picture = new Image();
    picture.src = at;
    await picture.decode();
    return picture.naturalWidth;
  })), await pictures());
  expect(Math.min(...sizes)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
