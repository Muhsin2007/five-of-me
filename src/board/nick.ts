import { BLOCKED_ANYWHERE, BLOCKED_WHOLE, INNOCENT } from './nick-words';

export const NICK_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
/** Used when the player skips the nick. */
export const DEFAULT_NICK = 'YOU';

/** Letters that a digit is read as, so that using digits does not get around the list. */
const READ_AS: Record<string, string> = {
  '0': 'O', '1': 'IL', '2': 'Z', '3': 'E', '4': 'A', '5': 'S', '6': 'G', '7': 'T', '8': 'B', '9': 'G',
};
/** Hate codes, refused only when the nick is exactly this. */
const BLOCKED_CODES = new Set(['148', '88H', 'H88', 'HH8', '8HH']);

const isDigit = (char: string): boolean => char >= '0' && char <= '9';
const reads = (char: string, letter: string): boolean => char === letter || (READ_AS[char]?.includes(letter) ?? false);

/** Any length, but only A-Z and 0-9. */
export function isValidNick(nick: string): boolean {
  return nick !== '' && [...nick].every((char) => NICK_CHARS.includes(char));
}

/** For every character, the places in the word where it can stand, as bits. */
type Places = Record<string, number>;

function placesIn(word: string): Places {
  return Object.fromEntries([...NICK_CHARS].map((char) =>
    [char, [...word].reduce((bits, letter, i) => bits | (reads(char, letter) ? 1 << i : 0), 0)]));
}

const ANYWHERE = BLOCKED_ANYWHERE.map((word) => ({ places: placesIn(word), last: 1 << (word.length - 1) }));

/**
 * True if the word is somewhere in the text. A letter may be repeated
 * ("FUUUCK"), and with skipDigits there may be digits in between ("5H9IT").
 * Bit i of reached means that the first i + 1 letters have just been read, so
 * the time grows only with the length of the text.
 */
function contains(text: string, { places, last }: (typeof ANYWHERE)[number], skipDigits: boolean): boolean {
  let reached = 0;
  for (const char of text) {
    const here = places[char] ?? 0;
    const stays = skipDigits && isDigit(char) ? reached : reached & here;
    reached = (((reached << 1) | 1) & here) | stays;
    if (reached & last) return true;
  }
  return false;
}

/** One pattern per word: the whole nick is the word, with repeated letters and digits around it. */
const letterPattern = (letter: string): string =>
  `[${letter}${Object.keys(READ_AS).filter((digit) => READ_AS[digit]!.includes(letter)).join('')}]`;
const toPattern = (word: string): string => [...word].map(letterPattern).join('');
const EXACT = new RegExp(`^(?:${[...BLOCKED_WHOLE, ...BLOCKED_ANYWHERE].map(toPattern).join('|')})$`);
const WITH_DIGITS_AROUND = new RegExp(`^[0-9]*(?:${
  BLOCKED_WHOLE.map((word) => [...word].map((letter) => `${letterPattern(letter)}+`).join('')).join('|')})[0-9]*$`);

export function isBlockedNick(nick: string): boolean {
  if (BLOCKED_CODES.has(nick) || nick.includes('1488')) return true;
  const letters = nick.replace(/[0-9]/g, '');
  // A plain number is refused only if all of it reads as a word.
  if (letters === '') return EXACT.test(nick);
  if (WITH_DIGITS_AROUND.test(nick) || WITH_DIGITS_AROUND.test(letters)) return true;

  // A space stands for an innocent word: nothing on the list can reach across it.
  const clean = (text: string): string => INNOCENT.reduce((rest, word) => rest.replaceAll(word, ' '), text);
  const typed = clean(nick);
  const plain = clean(letters);
  // In a nick that is mostly a number, digits between letters mean nothing.
  const skipDigits = letters.length * 2 >= nick.length;
  return ANYWHERE.some((word) => contains(typed, word, skipDigits) || contains(plain, word, false));
}
