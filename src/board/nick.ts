export const NICK_LENGTH = 3;
export const NICK_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
/** Used when the player skips the nick. */
export const DEFAULT_NICK = 'YOU';

/** Digits that are read as letters, so that using one does not get around the list. */
const LOOKALIKES: Record<string, string> = {
  '0': 'O', '2': 'Z', '3': 'E', '4': 'A', '5': 'S', '6': 'G', '7': 'T', '8': 'B', '9': 'G',
};

/** Short on purpose: slurs, sexual words, insults and hate codes that fit in three characters. */
const BLOCKED = new Set([
  'ASS', 'AZZ', 'CNT', 'COK', 'CUM', 'DIC', 'DIK', 'FAG', 'FAP', 'FCK', 'FKU', 'FUC', 'FUK', 'FUQ',
  'FUX', 'JAP', 'JIZ', 'KKK', 'KYS', 'NGR', 'NIG', 'PIS', 'SEX', 'SHT', 'SLT', 'SUK', 'TIT', 'TWT',
  'VAG', 'WTF', 'XXX',
]);
/** Number codes, compared as typed. */
const BLOCKED_CODES = new Set(['148', '88H', 'H88', 'HH8', '8HH']);

export function isValidNick(nick: string): boolean {
  return nick.length === NICK_LENGTH && [...nick].every((c) => NICK_CHARS.includes(c));
}

export function isBlockedNick(nick: string): boolean {
  if (BLOCKED_CODES.has(nick)) return true;
  const read = [...nick].map((c) => LOOKALIKES[c] ?? c).join('');
  return BLOCKED.has(read.replaceAll('1', 'I')) || BLOCKED.has(read.replaceAll('1', 'L'));
}
