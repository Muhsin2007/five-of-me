import { describe, expect, it } from 'vitest';
import { DEFAULT_NICK, NICK_CHARS, NICK_LENGTH, isBlockedNick, isValidNick } from '../src/board/nick';

describe('a valid nick', () => {
  it.each(['YOU', 'ABC', 'XYZ', '007', 'A1B', '999'])('may be %s', (nick) => {
    expect(isValidNick(nick)).toBe(true);
  });

  it.each([
    '', 'A', 'AB', 'ABCD', 'abc', 'Abc', 'A B', ' AB', 'AB ', 'A-B', 'AB_', 'A.B', 'AB\n',
    '\u00c9AB', '\u0410\u0412\u0421', '\uff21BC', 'A\u{1f600}',
  ])('may not be %j', (nick) => {
    expect(isValidNick(nick)).toBe(false);
  });

  it('is YOU by default, which is also allowed', () => {
    expect(DEFAULT_NICK).toBe('YOU');
    expect(isValidNick(DEFAULT_NICK)).toBe(true);
    expect(isBlockedNick(DEFAULT_NICK)).toBe(false);
  });

  it('can be made of every letter and digit the player is offered, and those are A-Z and 0-9', () => {
    expect([...NICK_CHARS].sort().join('')).toBe('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    for (const char of NICK_CHARS) expect(isValidNick(char.repeat(NICK_LENGTH)), char).toBe(true);
  });
});

describe('the blocklist', () => {
  it.each(['ASS', 'FUK', 'FUC', 'FCK', 'SEX', 'FAG', 'NIG', 'KKK', 'CUM', 'TIT', 'WTF'])('blocks %s', (nick) => {
    expect(isBlockedNick(nick)).toBe(true);
  });

  it.each([
    ['A55', 'ASS'], ['4SS', 'ASS'], ['455', 'ASS'], ['S3X', 'SEX'], ['53X', 'SEX'], ['F4G', 'FAG'], ['FA6', 'FAG'],
    ['N1G', 'NIG'], ['N16', 'NIG'], ['T1T', 'TIT'], ['717', 'TIT'], ['D1K', 'DIK'], ['C0K', 'COK'], ['5H7', 'SHT'],
    ['J4P', 'JAP'], ['51T', 'SLT'], ['P15', 'PIS'], ['W7F', 'WTF'], ['A22', 'AZZ'], ['J12', 'JIZ'],
  ])('blocks %s, which reads as %s', (nick, word) => {
    expect(isBlockedNick(word)).toBe(true);
    expect(isBlockedNick(nick)).toBe(true);
  });

  it.each(['SIT', 'BOB', 'ACE', '007', 'ABC', 'CAT', 'GG1', '123', '2ND', 'TOP', 'S1R', 'MAX', 'BT1'])('allows %s', (nick) => {
    expect(isValidNick(nick)).toBe(true);
    expect(isBlockedNick(nick)).toBe(false);
  });
});
