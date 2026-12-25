import { readFileSync, readdirSync } from 'node:fs';
import { build, type Rolldown } from 'vite';
import { beforeAll, expect, it } from 'vitest';

/** Texts of the development tools. They survive minifying, so they show whether the tools were built in. */
const PANEL = ['Tuning panel (F2)', 'Restart round', 'Copy JSON'];
const HOOK = '__fiveOfMe';

let output: Rolldown.RolldownOutput['output'];

beforeAll(async () => {
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const result = await build({ mode: 'production', logLevel: 'silent', build: { write: false } });
  process.env.NODE_ENV = before;
  if (!('output' in result)) throw new Error('Expected one build');
  output = result.output;
}, 60_000);

it('the production build contains neither the tuning panel nor the test hook', () => {
  const source = readFileSync('src/dev/TuningPanel.ts', 'utf8');
  for (const text of PANEL) expect(source).toContain(text);
  expect(readFileSync('src/main.ts', 'utf8')).toContain(HOOK);

  const files = output.map((file) => ({ name: file.fileName, text: file.type === 'chunk' ? file.code : String(file.source) }));
  // The build is the whole game...
  expect(files.some(({ text }) => text.includes('You are the whole team.'))).toBe(true);
  // ...without the tools.
  for (const { name, text } of files) {
    for (const tool of [...PANEL, HOOK]) expect(text.includes(tool), `${tool} in ${name}`).toBe(false);
  }
});

it('of the folder art only the version 2 pictures, the typeface and its licence are built in, and the pictures are smaller than 4 MB', () => {
  const assets = output.filter((file) => file.type === 'asset');
  const pictures = readdirSync('art/v2').filter((file) => /\.(png|webp)$/.test(file));
  expect(pictures).toHaveLength(23);
  const art = assets.filter(({ originalFileNames }) => originalFileNames.some((file) => /^art\/.*\.(png|webp)$/.test(file)));
  expect(art.flatMap(({ originalFileNames }) => originalFileNames).sort()).toEqual(pictures.map((file) => `art/v2/${file}`).sort());
  expect(assets.filter(({ fileName }) => /preview|readme|blend|mockup/i.test(fileName))).toEqual([]);
  expect(assets.filter(({ fileName }) => fileName.endsWith('.woff2'))).toHaveLength(3);
  expect(assets.map(({ fileName }) => fileName)).toContain('fonts/OFL.txt');
  expect(art.reduce((sum, { source }) => sum + source.length, 0)).toBeLessThan(4_000_000);
});

it('the licences of the game and of every built-in package travel with it', () => {
  const licences = output.find(({ fileName }) => fileName === 'licences.txt');
  const text = licences?.type === 'asset' ? String(licences.source) : '';
  for (const part of ['MIT License', 'phaser/LICENSE.md', 'Richard Davey', 'idb/LICENSE', 'workbox-window/LICENSE', 'Google LLC']) {
    expect(text).toContain(part);
  }
  // A new dependency needs its licence here too.
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> };
  for (const name of Object.keys(dependencies)) expect(text).toContain(`${name}/LICENSE`);
});
