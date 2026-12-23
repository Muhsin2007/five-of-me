import type Phaser from 'phaser';

/** No text of this many characters fits on the screen, so longer ones are cut before measuring. */
const MOST = 80;

/**
 * Shortens the text of a label with "..." until it is at most maxWidth wide.
 * With keepEnd the end stays visible instead of the beginning.
 */
export function fitText(label: Phaser.GameObjects.Text, maxWidth: number, keepEnd = false): void {
  const full = label.text;
  if (full.length <= MOST && label.width <= maxWidth) return;
  let length = Math.min(full.length - 1, MOST);
  do {
    label.setText(keepEnd ? `...${full.slice(-length)}` : `${full.slice(0, length)}...`);
    length -= 1;
  } while (label.width > maxWidth && length > 0);
}
