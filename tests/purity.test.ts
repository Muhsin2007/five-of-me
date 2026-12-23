import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The simulation must not depend on time, randomness, the browser or inexact maths. */

const SIM_DIR = join(import.meta.dirname, '../src/sim');
const EXACT_MATH = ['sqrt', 'min', 'max', 'abs', 'floor', 'imul'];
const FORBIDDEN = [
  /\bDate\b/, /\bperformance\b/, /\bphaser\b/i, /\bwindow\b/, /\bdocument\b/,
  /\brequestAnimationFrame\b/, /\*\*/,
];

/** Strings are matched first, so comment markers inside them are left alone. */
function stripComments(source: string): string {
  return source.replace(
    /('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    (_, text: string | undefined) => text ?? ' ',
  );
}

function violations(source: string): string[] {
  const code = stripComments(source);
  const found: string[] = [];
  for (const pattern of FORBIDDEN) {
    const hit = pattern.exec(code);
    if (hit) found.push(hit[0]);
  }
  // Any use of Math other than Math.<exact member> is rejected, aliases included.
  for (const [, member] of code.matchAll(/\bMath\b(?:\s*\.\s*(\w+))?/g)) {
    if (!member || !EXACT_MATH.includes(member)) found.push(`Math.${member ?? '?'}`);
  }
  for (const [, path] of code.matchAll(/(?:\bfrom|\bimport|\bimport\s*\(|\brequire\s*\()\s*['"`]([^'"`]*)['"`]/g)) {
    if (!/^(\.\/[\w-]+|\.\.\/config|\.\.\/maps(\/[\w-]+)?)$/.test(path!)) found.push(`import ${path}`);
  }
  return found;
}

describe('simulation purity', () => {
  const files = readdirSync(SIM_DIR, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));

  it('finds the simulation files', () => {
    expect(files).toEqual(expect.arrayContaining(['sim.ts', 'run.ts', 'hash.ts', 'geometry.ts']));
  });

  it.each(files)('%s is pure', (file) => {
    expect(violations(readFileSync(join(SIM_DIR, file), 'utf8'))).toEqual([]);
  });
});

describe('the purity scanner itself', () => {
  it.each([
    'const a = Math.random();',
    'const a = Date.now();',
    'const a = new Date();',
    'const a = performance.now();',
    ...['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'pow', 'hypot', 'exp', 'log', 'cbrt']
      .map((f) => `const a = Math.${f}(1);`),
    'const a = 2 ** 3;',
    'const { sin } = Math;',
    "const a = Math['sin'](1);",
    'window.alert(1);',
    'document.title;',
    'requestAnimationFrame(f);',
    "import Phaser from 'phaser';",
    "import { a } from '../render/a';",
    "import '../scenes/a';",
    "import { a } from '../maps/../render/a';",
    "const a = await import('../main');",
    "const url = 'http://x'; Math.random();",
  ])('rejects %s', (code) => {
    expect(violations(code)).not.toEqual([]);
  });

  it.each([
    '// Math.random() and Date\nconst a = Math.sqrt(2);',
    '/** window ** document */ const a = Math.imul(2, 3) * 4;',
    "import { SIM } from '../config';\nimport { a } from './geometry';",
    "import type { MapData } from '../maps/types';",
  ])('accepts %s', (code) => {
    expect(violations(code)).toEqual([]);
  });
});
