import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { build } from 'vite';

/** GitHub Pages serves the game from a folder of its host, not from the top. This does the same. */
test.describe.configure({ mode: 'serial', timeout: 120_000 });

const FOLDER = '/five-of-me/';
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json',
};

let server: Server;
let origin: string;
/** Paths that were asked for and are not there, as the server saw them. */
let missing: string[];

test.beforeAll(async ({ browserName }) => {
  const port = { chromium: 5194, firefox: 5195, webkit: 5196 }[browserName];
  const outDir = join(import.meta.dirname, `../../node_modules/.cache/pages-${browserName}`);
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  await build({ mode: 'production', logLevel: 'error', build: { outDir, emptyOutDir: true } });
  process.env.NODE_ENV = before;

  server = createServer((request, response) => {
    const { pathname } = new URL(request.url!, 'http://localhost');
    const inside = pathname.startsWith(FOLDER) ? normalize(pathname.slice(FOLDER.length) || 'index.html') : null;
    const file = inside && !inside.startsWith('..') ? readFile(join(outDir, inside)) : Promise.reject(new Error('outside'));
    file.then(
      (body) => response.writeHead(200, { 'content-type': TYPES[extname(inside!)] ?? 'application/octet-stream' }).end(body),
      () => {
        missing.push(pathname);
        response.writeHead(404).end();
      },
    );
  });
  await new Promise<void>((done) => server.listen(port, done));
  origin = `http://localhost:${port}`;
});

test.beforeEach(() => { missing = []; });

test.afterAll(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
});

async function openGame(page: Page, hash = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}${FOLDER}${hash}`);
  await expect(page.locator('canvas')).toBeVisible();
  // Every picture has been asked for.
  await expect.poll(() => page.evaluate(() => performance.getEntriesByType('resource')
    .filter(({ name }) => /assets\/.*\.(png|webp)$/.test(name)).length), { timeout: 30_000 }).toBe(23);
  return errors;
}

test('the game runs in a folder of a host, asks for nothing outside of it and works offline there', async ({ page }) => {
  const errors = await openGame(page);
  const scope = await page.evaluate(async () => {
    const { scope } = await navigator.serviceWorker.ready;
    while (!navigator.serviceWorker.controller) await new Promise((done) => setTimeout(done, 50));
    return scope;
  });
  expect(scope).toBe(`${origin}${FOLDER}`);

  const manifest = await page.evaluate(async () => {
    const at = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href;
    const { start_url, icons } = await (await fetch(at)).json() as { start_url: string; icons: { src: string }[] };
    const urls = [start_url, ...icons.map(({ src }) => src)].map((url) => new URL(url, at).href);
    return Promise.all(urls.map(async (url) => ({ url, ok: (await fetch(url)).ok })));
  });
  for (const { url, ok } of manifest) {
    expect(url.startsWith(`${origin}${FOLDER}`), url).toBe(true);
    expect(ok, url).toBe(true);
  }
  expect(missing).toEqual([]);

  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  await expect(fetch(`${origin}${FOLDER}`)).rejects.toThrow();
  await page.reload();
  await expect(page.locator('canvas')).toBeVisible();
  await new Promise<void>((done) => server.listen(Number(new URL(origin).port), done));
  expect(errors).toEqual([]);
});

test('a link of a friend keeps the folder in the address', async ({ page }) => {
  const errors = await openGame(page, '#run=damaged');
  expect(page.url()).toBe(`${origin}${FOLDER}`);
  expect(missing).toEqual([]);
  expect(errors).toEqual([]);
});
