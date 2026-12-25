import manifest from '../../art/v2/manifest.json';

/** The three cuts of the game's typeface, served from our own address. */
const FILES = import.meta.glob<string>('../../art/v2/fonts/*.woff2', { eager: true, query: '?url', import: 'default' });

const { family } = manifest.fonts;
export type Weight = 500 | 600 | 700;

/** Falls back to a narrow system font, so that texts keep about the same width. */
export const FONT = `"${family}", "Arial Narrow", "Roboto Condensed", system-ui, sans-serif`;

/** Nobody waits longer than this for a font. */
const LIMIT_MS = 3000;

let loading: Promise<void> | undefined;

/** Loads the typeface before the first text is drawn: a canvas does not redraw when a font arrives later. */
export function loadFonts(): Promise<void> {
  return (loading ??= load());
}

async function load(): Promise<void> {
  if (!('fonts' in document)) return;
  const faces = ([500, 600, 700] as const).map(async (weight) => {
    const face = new FontFace(family, `url(${FILES[`../../art/v2/${manifest.fonts[weight]}`]})`, { weight: String(weight) });
    document.fonts.add(await face.load());
  });
  const loaded = Promise.allSettled(faces).then(() => document.fonts.ready).then(() => {});
  await Promise.race([loaded, new Promise<void>((resolve) => setTimeout(resolve, LIMIT_MS))]);
}
