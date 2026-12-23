import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { build } from 'vite';

/** Texts of the development tools. They survive minifying, so they show whether the tools were built in. */
const PANEL = ['Tuning panel (F2)', 'Restart round', 'Copy JSON'];
const HOOK = '__fiveOfMe';

it('the production build contains neither the tuning panel nor the test hook', async () => {
  const source = readFileSync('src/dev/TuningPanel.ts', 'utf8');
  for (const text of PANEL) expect(source).toContain(text);
  expect(readFileSync('src/main.ts', 'utf8')).toContain(HOOK);

  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const result = await build({ mode: 'production', logLevel: 'silent', build: { write: false } });
  process.env.NODE_ENV = before;
  if (!('output' in result)) throw new Error('Expected one build');
  const files = result.output.map((file) => ({ name: file.fileName, text: file.type === 'chunk' ? file.code : String(file.source) }));
  // The build is the whole game...
  expect(files.some(({ text }) => text.includes('You are the whole team.'))).toBe(true);
  // ...without the tools.
  for (const { name, text } of files) {
    for (const tool of [...PANEL, HOOK]) expect(text.includes(tool), `${tool} in ${name}`).toBe(false);
  }
}, 60_000);
