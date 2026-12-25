import { expect, test } from '@playwright/test';
import { scenes, skipIntro, texts, toPage, watchErrors } from './game';

/** The picture itself. The dev server also has a module with its address, which ends in a query. */
const file = (name: string): RegExp => new RegExp(`art/v2/${name}\\.png$`);

test('every picture has arrived before the intro begins', async ({ page }) => {
  const errors = watchErrors(page);
  const arrived = new Set<string>();
  // The picture of the site waits until the test lets it through. Nothing may start without it.
  let release = (): void => {};
  const released = new Promise<void>((done) => { release = done; });
  await page.route(file('site'), async (route) => {
    await released;
    await route.continue();
  });
  page.on('response', (response) => {
    const name = /art\/v2\/([\w-]+\.(png|webp))$/.exec(response.url())?.[1];
    if (name) arrived.add(name);
  });
  await page.goto('/');
  // A scene only counts as active once it has loaded.
  await expect.poll(() => arrived.size, { timeout: 30_000 }).toBe(22);
  await page.waitForTimeout(1000);
  expect(await scenes(page)).toEqual([]);
  release();
  await expect.poll(async () => (await scenes(page))?.at(-1), { timeout: 30_000 }).toMatch(/^(intro|menu)$/);
  expect(arrived.size).toBe(23);
  expect([...arrived].filter((name) => name.includes('preview'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a picture that does not load can be asked for again with a click', async ({ page }) => {
  let broken = true;
  await page.route(file('wall'), (route) => (broken ? route.abort() : route.continue()));
  await page.goto('/');
  await expect.poll(() => texts(page).catch(() => []), { timeout: 30_000 }).toContain('Click to try again');
  expect(await scenes(page)).toEqual(['loading']);
  broken = false;
  const at = await toPage(page, { x: 800, y: 600 });
  await page.mouse.click(at.x, at.y);
  await skipIntro(page);
});
