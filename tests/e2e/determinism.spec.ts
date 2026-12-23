import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { MapData } from '../../src/maps/types';
import { ALL_KINDS, DIGEST_SEEDS, digestRuns, type RunDigest } from '../helpers';

// Node cannot import JSON the way Vite does, so the maps are read from disk.
const MAPS_DIR = join(import.meta.dirname, '../../src/maps');
const maps = [ALL_KINDS, ...readdirSync(MAPS_DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(MAPS_DIR, f), 'utf8')) as MapData)];

const byKey = (a: RunDigest, b: RunDigest): number => a.map.localeCompare(b.map) || a.seed - b.seed;

test('the browser simulates every seeded run exactly like Node', async ({ page }) => {
  await page.goto('/tests/e2e/harness.html');
  await page.waitForFunction(() => window.__digests !== undefined);
  const browser = await page.evaluate(() => window.__digests!);

  const node = digestRuns(maps);
  expect(node.length).toBe(maps.length * DIGEST_SEEDS);
  expect(browser.sort(byKey)).toEqual(node.sort(byKey));
});
