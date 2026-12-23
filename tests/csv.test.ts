import { describe, expect, it } from 'vitest';
import { runsToCsv } from '../src/board/csv';
import type { Run } from '../src/board/types';

const HEADER = 'nick,won,members,seconds,kills,captureTicks,mapId,simVersion,createdAt,source';
const CREATED_AT = Date.UTC(2026, 0, 2, 3, 4, 5, 6);

function makeRun(overrides: Partial<Run> = {}): Run {
  return {
    id: 'private-id',
    nick: 'ACE',
    won: true,
    members: 2,
    timeTicks: 505,
    kills: 3,
    captureTicks: 150,
    mapId: 'map-1',
    simVersion: 4,
    createdAt: CREATED_AT,
    source: 'player',
    rounds: [new Uint8Array([211, 212])],
    ...overrides,
  };
}

describe('runsToCsv', () => {
  it('exports only the header for an empty list', () => {
    expect(runsToCsv([])).toBe(`${HEADER}\r\n`);
  });

  it('exports a win with seconds to two decimal places and a UTC date', () => {
    expect(runsToCsv([makeRun()])).toBe(
      `${HEADER}\r\nACE,true,2,8.42,3,150,map-1,4,2026-01-02T03:04:05.006Z,player\r\n`,
    );
  });

  it('leaves seconds empty for a loss', () => {
    expect(runsToCsv([makeRun({ won: false, members: 5, timeTicks: 720, kills: 4, captureTicks: 90 })]))
      .toBe(`${HEADER}\r\nACE,false,5,,4,90,map-1,4,2026-01-02T03:04:05.006Z,player\r\n`);
  });

  it('sorts runs by leaderboard ranking', () => {
    const slowerWin = makeRun({ nick: 'SLO', timeTicks: 600, createdAt: 1 });
    const betterWin = makeRun({ nick: 'TOP', timeTicks: 500, createdAt: 2 });
    const loss = makeRun({ nick: 'LOS', won: false, kills: 5, captureTicks: 150, createdAt: 0 });

    expect(runsToCsv([loss, slowerWin, betterWin]).split('\r\n').slice(1, -1).map((row) => row.split(',')[0]))
      .toEqual(['TOP', 'SLO', 'LOS']);
  });

  it('does not change the input array', () => {
    const runs = [makeRun({ won: false }), makeRun({ timeTicks: 600 }), makeRun({ timeTicks: 500 })];
    const before = [...runs];

    runsToCsv(runs);

    expect(runs).toEqual(before);
  });

  it('includes demo runs and identifies their source', () => {
    expect(runsToCsv([makeRun({ source: 'demo' })])).toContain(',demo\r\n');
  });

  it('quotes values containing commas, quotes, or line breaks and doubles embedded quotes', () => {
    const run = makeRun({ nick: 'A,"B\nC', mapId: 'map,one' });

    expect(runsToCsv([run])).toBe(
      `${HEADER}\r\n"A,""B\nC",true,2,8.42,3,150,"map,one",4,2026-01-02T03:04:05.006Z,player\r\n`,
    );
  });

  it('does not export ids or recordings', () => {
    const csv = runsToCsv([makeRun()]);

    expect(csv).not.toContain('private-id');
    expect(csv).not.toContain('211');
    expect(csv).not.toContain('212');
    expect(csv.split('\r\n')[1]!.split(',')).toHaveLength(10);
  });
});