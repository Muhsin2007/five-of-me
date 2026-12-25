import { describe, expect, it } from 'vitest';
import { loadDemoRuns } from '../src/board/demos';
import { compareRuns, neighbours, placeAmong, playedAsDaily, rivalsOf } from '../src/board/ranking';
import type { Run } from '../src/board/types';
import { SIM } from '../src/config';
import { almost } from '../src/goals/almost';
import { dayOf, isDay, levelOfDay } from '../src/goals/day';
import { shortNick } from '../src/goals/names';
import { describeDuel, isBehind, ownBest } from '../src/goals/race';
import { nextStar, starsOf } from '../src/goals/stars';
import { nearestTarget } from '../src/goals/target';
import { MAPS } from '../src/maps';
import { NO_PROGRESS, withResult, withTitles, type Progress } from '../src/progress/progress';

let ids = 0;
function win(members: number, timeTicks: number, parts: Partial<Run> = {}): Run {
  return {
    id: `run-${ids++}`, nick: 'YOU', won: true, members, timeTicks, kills: 2, captureTicks: SIM.captureTicks,
    mapId: 'crossfire', simVersion: SIM.version, createdAt: 1000, source: 'player', rounds: [], ...parts,
  };
}
const loss = (kills: number, captureTicks: number, parts: Partial<Run> = {}): Run =>
  win(SIM.maxMembers, SIM.roundTicks, { won: false, kills, captureTicks, ...parts });

describe('stars', () => {
  it.each([[1, 3], [2, 3], [3, 2], [4, 1], [5, 1]])('a win with %i members has %i', (members, stars) => {
    expect(starsOf({ won: true, members })).toBe(stars);
  });
  it('a loss or an unplayed level has none', () => {
    expect(starsOf({ won: false, members: 5 })).toBe(0);
    expect(starsOf(undefined)).toBe(0);
  });
  it('says what the next one needs, until there is none', () => {
    expect([undefined, win(5, 9), win(3, 9), win(2, 9)].map(nextStar)).toEqual([
      'First star: win', 'Next star: win with 3 of me', 'Next star: win with 2 of me', null,
    ]);
  });
});

describe('almost', () => {
  it('names the missing part of a capture, never too little', () => {
    expect(almost({ kills: 0, captureTicks: 102 }, 3)).toBe('0.8 s short of the capture');
    // 0.05 s
    expect(almost({ kills: 3, captureTicks: 147 }, 3)).toBe('0.1 s short of the capture');
    expect(almost({ kills: 0, captureTicks: 1 }, 3)).toBe('2.5 s short of the capture');
  });
  it('counts the guards only when a single one is left', () => {
    expect(almost({ kills: 2, captureTicks: 0 }, 3)).toBe('1 guard left');
    expect(almost({ kills: 1, captureTicks: 0 }, 3)).toBeNull();
  });
  it('says nothing after a round without a kill, or without a guard left', () => {
    expect(almost({ kills: 0, captureTicks: 0 }, 1)).toBeNull();
    expect(almost({ kills: 3, captureTicks: 0 }, 3)).toBeNull();
  });
});

describe('the nearest target', () => {
  const run = win(3, 500);
  const max = (members: number, ticks: number): Run => win(members, ticks, { nick: 'MAX' });

  it('is the next place above on the leaderboard', () => {
    expect(nearestTarget(run, [win(2, 100, { nick: 'KAI' }), max(3, 481), win(3, 600)])).toBe('0.32 s behind MAX');
    expect(nearestTarget(run, [max(2, 700), win(4, 100)])).toBe('MAX did it with 2');
    expect(nearestTarget(run, [win(3, 440)])).toBe('1.00 s behind an earlier run');
  });
  it('is the lead over the second one for the first', () => {
    expect(nearestTarget(run, [run, max(3, 560)])).toBe('1.00 s ahead of MAX');
    expect(nearestTarget(run, [max(5, 100)])).toBe('MAX needed 5');
    expect(nearestTarget(run, [loss(1, 0)])).toBe('The only win so far');
  });
  it('is nothing without another player', () => {
    expect(nearestTarget(run, [run, win(1, 100, { source: 'demo', nick: 'BOT' })])).toBeNull();
  });
  it('compares lost runs by guards, then by capture', () => {
    expect(nearestTarget(loss(1, 0), [max(4, 300)])).toBe('MAX won with 4');
    expect(nearestTarget(loss(1, 0), [loss(2, 0, { nick: 'MAX' })])).toBe('1 guard behind MAX');
    expect(nearestTarget(loss(1, 30), [loss(1, 90, { nick: 'MAX' })])).toBe('1.00 s of capture behind MAX');
    expect(nearestTarget(loss(3, 0), [loss(1, 90, { nick: 'MAX' })])).toBe('2 guards ahead of MAX');
  });
  it('knows an equal run and the own best one', () => {
    expect(nearestTarget(win(3, 500, { createdAt: 2000 }), [max(3, 500)])).toBe('Level with MAX');
    const own = win(3, 470);
    expect(nearestTarget(run, [own], own.id)).toBe('0.50 s behind your best');
  });
  it('never contradicts the place', () => {
    const others = [win(3, 480), win(2, 700), win(3, 500, { createdAt: 5 }), loss(2, 5), win(3, 501)];
    const { above, below } = neighbours(run, [...others, run]);
    expect([...above, run, ...below]).toEqual([...others, run].sort(compareRuns));
    expect(placeAmong(run, [...others, run])).toEqual({ place: above.length + 1, of: 6 });
  });
  it('compares a run of the level of the day only with others of that', () => {
    const daily = win(3, 500, { day: '2026-12-25' });
    const same = win(3, 400, { day: '2026-12-25' });
    const all = [same, win(1, 100), win(3, 300, { day: '2026-12-24' })];
    expect(rivalsOf(daily, all)).toEqual([same]);
    expect(playedAsDaily(all, '2026-12-25')).toEqual([same]);
    expect(rivalsOf(run, all)).toHaveLength(3);
  });
  it('cuts a very long nick', () => {
    expect(shortNick('A'.repeat(300))).toBe(`${'A'.repeat(14)}...`);
    expect(shortNick('A'.repeat(14))).toBe('A'.repeat(14));
  });
});

describe('races', () => {
  const mine = win(3, 500);
  const progress = withResult(NO_PROGRESS, 'crossfire', mine, mine.id);

  it('keep the id of the best win, not of a loss or a worse one', () => {
    expect(progress.own).toEqual({ crossfire: mine.id });
    expect(withResult(NO_PROGRESS, 'crossfire', loss(1, 0), 'lost').own).toEqual({});
    expect(withResult(progress, 'crossfire', win(4, 100), 'worse').own).toEqual({ crossfire: mine.id });
    expect(withResult(progress, 'crossfire', win(2, 100), 'better').own).toEqual({ crossfire: 'better' });
  });
  it('find the own best run, or an equal one when it is gone', () => {
    const equal = win(3, 500);
    expect(ownBest(progress, 'crossfire', [win(1, 100), equal, mine])).toBe(mine);
    expect(ownBest(progress, 'crossfire', [win(1, 100), equal])).toBe(equal);
    expect(ownBest(progress, 'crossfire', [win(1, 100)])).toBeUndefined();
    expect(ownBest({ ...progress, own: {} }, 'crossfire', [mine])).toBe(mine);
    expect(ownBest(NO_PROGRESS, 'crossfire', [mine])).toBeUndefined();
  });
  it('never take a run of a bot for an own one', () => {
    expect(ownBest(progress, 'crossfire', [{ ...mine, source: 'demo' }])).toBeUndefined();
  });
  it('are lost only when nothing can change it', () => {
    const ghost = win(2, 400);
    expect(isBehind({ round: 1, tick: 700, capture: 0 }, ghost)).toBe(false);
    expect(isBehind({ round: 3, tick: 0, capture: 0 }, ghost)).toBe(true);
    // A capture from here on would end at tick 400 or 401.
    expect(isBehind({ round: 2, tick: 250, capture: 0 }, ghost)).toBe(false);
    expect(isBehind({ round: 2, tick: 251, capture: 0 }, ghost)).toBe(true);
    expect(isBehind({ round: 2, tick: 380, capture: 130 }, ghost)).toBe(false);
  });
  it('against a friend end with one sentence', () => {
    const kai = win(3, 500, { nick: 'KAI' });
    expect(describeDuel(win(3, 476), kai)).toBe('You beat KAI by 0.40 s');
    expect(describeDuel(win(3, 524), kai)).toBe('KAI stays ahead by 0.40 s');
    expect(describeDuel(win(3, 500), kai)).toBe('You and KAI are level');
    expect(describeDuel(win(2, 700), kai)).toBe('You beat KAI with 2 against 3');
    expect(describeDuel(win(4, 100), kai)).toBe('KAI stays ahead with 3 against 4');
    expect(describeDuel(loss(2, 100), kai)).toBe('KAI stays ahead');
    expect(describeDuel(loss(2, 100), { ...kai, nick: 'YOU' })).toBe('Your friend stays ahead');
  });
});

describe('titles in the progress', () => {
  it('are kept once each, in the order of the list', () => {
    const one = withTitles(NO_PROGRESS, 'timing', ['ghost']);
    const two = withTitles(one, 'timing', ['lone-wolf', 'ghost']);
    expect(two.titles).toEqual({ timing: ['lone-wolf', 'ghost'] });
    expect(withTitles(two, 'timing', ['ghost'])).toBe(two);
    const none: Progress = withTitles(two, 'alarm', []);
    expect(none).toBe(two);
  });
});

describe('the level of the day', () => {
  const day = (i: number): string => new Date(Date.UTC(2026, 11, 25 + i)).toISOString().slice(0, 10);

  it('is the same for the same date', () => {
    expect(levelOfDay('2026-12-25')).toBe(levelOfDay('2026-12-25'));
  });
  it('never comes twice running, and brings every level equally often', () => {
    const levels = Array.from({ length: 9 * 81 }, (_, i) => levelOfDay(day(i)).id);
    for (let i = 1; i < levels.length; i++) expect(levels[i]).not.toBe(levels[i - 1]);
    for (const { id } of MAPS) {
      const times = levels.filter((level) => level === id).length;
      expect(Math.abs(times - 81)).toBeLessThanOrEqual(1);
    }
  });
  it('changes at local midnight', () => {
    expect(dayOf(new Date(2026, 11, 25, 23, 59, 59).getTime())).toBe('2026-12-25');
    expect(dayOf(new Date(2026, 11, 26).getTime())).toBe('2026-12-26');
    expect(dayOf(new Date(2027, 0, 1, 0, 1).getTime())).toBe('2027-01-01');
  });
  it.each(['2026-02-30', '2026-13-01', '26-01-01', '2026-1-1', '', 'today', 20261225, null, undefined])('%s is no date', (value) => {
    expect(isDay(value)).toBe(false);
  });
  it('accepts a leap day', () => expect(isDay('2028-02-29')).toBe(true));
});

it('no demo run belongs to a level of the day', () => {
  expect(loadDemoRuns().some((run) => run.day !== undefined)).toBe(false);
});

