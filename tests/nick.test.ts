import { describe, expect, it } from 'vitest';
import { DEFAULT_NICK, NICK_CHARS, isBlockedNick, isValidNick } from '../src/board/nick';
import { BLOCKED_ANYWHERE, BLOCKED_WHOLE, INNOCENT } from '../src/board/nick-words';

describe('a valid nick', () => {
  it.each(['YOU', 'ABC', 'XYZ', '007', 'A1B', '999', 'A', 'AB', 'ABCD', 'CAPTAINCLONE2026', 'A'.repeat(5000)])('may be %s', (nick) => {
    expect(isValidNick(nick)).toBe(true);
  });

  it.each([
    '', 'abc', 'Abc', 'A B', ' AB', 'AB ', 'A-B', 'AB_', 'A.B', 'AB\n',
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
    for (const char of NICK_CHARS) expect(isValidNick(char), char).toBe(true);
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

  it.each(['SIT', 'BOB', 'ACE', '007', 'ABC', 'CAT', 'GG1', '123', '2ND', 'TOP', 'S1R', 'MAX', 'BT1', 'A33', 'J13'])('allows %s', (nick) => {
    expect(isValidNick(nick)).toBe(true);
    expect(isBlockedNick(nick)).toBe(false);
  });
});

describe('the blocklist in longer nicks', () => {
  it('blocks every word on it, alone, in digits, and with digits around', () => {
    const digits: Record<string, string> = { O: '0', I: '1', E: '3', A: '4', S: '5', T: '7', B: '8' };
    for (const word of [...BLOCKED_ANYWHERE, ...BLOCKED_WHOLE]) {
      expect(isBlockedNick(word), word).toBe(true);
      expect(isBlockedNick([...word].map((c) => digits[c] ?? c).join('')), `${word} in digits`).toBe(true);
      if (/[A-Z]/.test(word)) expect(isBlockedNick(`7${word}2026`), `${word} with digits around`).toBe(true);
    }
  });

  it('finds the words inside a nick of any length', () => {
    for (const word of BLOCKED_ANYWHERE) expect(isBlockedNick(`MR${word}MAN`), word).toBe(true);
    expect(isBlockedNick(`${'A'.repeat(5000)}FUCK${'B'.repeat(5000)}`)).toBe(true);
  });

  it.each([
    'FUUUUCK', 'FFUUCCKK', 'F1U1C1K', '5H9IT', 'SH1T', '5H17', 'B1TCHPLEASE', 'BIGD1CKENERGY', 'P0RN0', 'N1GG3R', 'NNIGGERR',
    'BLYAT', 'BLYAAAT', 'SUKABLYAT', 'XUYLO', 'POSHELNAHUY', 'HUYLO', 'PIZDEC', 'PI3DA', 'EBANIY', 'DOLBOEB', 'MUDAK', 'PIDOR228',
    'ZAEBAL', 'CYKABLYAT', 'JALAB', 'QOTOQBOSH', 'ASS123', '1A5S1', 'X1488X', 'ESSEXSEX', 'CLASSFUCK',
  ])('blocks %s', (nick) => {
    expect(isBlockedNick(nick)).toBe(true);
  });

  it.each([
    'CLASS', 'GRASSHOPPER', 'ASSASSIN', 'PASSENGER', 'CANAL', 'ANALYST', 'PARSER', 'GRAPE', 'TITAN', 'TITANIC', 'SPIDERMAN',
    'BASEMENT', 'COCOON', 'SCRAP', 'SATURDAY', 'COMPUTATION', 'CATHODE', 'DOCUMENT', 'CUCUMBER', 'NIGHT', 'KNIGHT', 'NIGERIA',
    'MISSISSIPPI', 'FUKUSHIMA', 'FIREBALL', 'BASEBALL', 'BLUEBANANA', 'DEBUT', 'DEBATER', 'LEBANON', 'EBAY', 'TABLET', 'BAZOOKA',
    'MANDARIN', 'ZELDA', 'BOSSEXTREME', 'SHADOWHUNTER', 'DRAGONSLAYER', 'CLONEMASTER2026', 'UTKIR', 'ALISHER', 'DILSHOD', 'SEVARA',
    '2024555', '4152535', 'X8123008', 'A2525', '20260117',
  ])('allows %s', (nick) => {
    expect(isValidNick(nick)).toBe(true);
    expect(isBlockedNick(nick)).toBe(false);
  });

  it('allows every innocent word that contains a refused one', () => {
    for (const word of INNOCENT) expect(isBlockedNick(word), word).toBe(false);
  });

  it('stays fast for a very long nick', () => {
    const start = performance.now();
    isBlockedNick('5351'.repeat(5000) + 'A'.repeat(20000));
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
