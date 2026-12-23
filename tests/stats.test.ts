import { describe, expect, it } from 'vitest';
import { SIM } from '../src/config';
import { statsByMap } from '../src/board/stats';
import type { Run } from '../src/board/types';

function makeRun(overrides: Partial<Run> = {}): Run {
  return {
    id: 'run-id',
    nick: 'YOU',
    won: true,
    members: 2,
    timeTicks: 300,
    kills: 0,
    captureTicks: SIM.captureTicks,
    mapId: 'map-1',
    simVersion: SIM.version,
    createdAt: 0,
    source: 'player',
    rounds: [],
    ...overrides,
  };
}

describe('statsByMap', () => {
  it('returns requested maps in order with zero stats when there are no runs', () => {
    expect(statsByMap([], ['map-2', 'map-1'])).toEqual([
      { mapId: 'map-2', runs: 0, wins: 0, winsByMembers: [0, 0, 0, 0, 0], medianWinSeconds: null },
      { mapId: 'map-1', runs: 0, wins: 0, winsByMembers: [0, 0, 0, 0, 0], medianWinSeconds: null },
    ]);
  });

  it('counts losses but has no win stats for maps with only lost runs', () => {
    expect(statsByMap([makeRun({ won: false }), makeRun({ won: false, id: 'run-2' })], ['map-1']))
      .toEqual([{
        mapId: 'map-1', runs: 2, wins: 0, winsByMembers: [0, 0, 0, 0, 0], medianWinSeconds: null,
      }]);
  });

  it('counts wins with one and five members in the corresponding indexes', () => {
    expect(statsByMap([
      makeRun({ members: 1, timeTicks: 120 }),
      makeRun({ members: 5, timeTicks: 240, id: 'run-2' }),
    ], ['map-1'])).toEqual([{
      mapId: 'map-1', runs: 2, wins: 2, winsByMembers: [1, 0, 0, 0, 1], medianWinSeconds: 3,
    }]);
  });

  it('uses the middle winning time as the odd median', () => {
    const runs = [120, 480, 300].map((timeTicks, i) => makeRun({ timeTicks, id: `run-${i}` }));

    expect(statsByMap(runs, ['map-1'])[0]!.medianWinSeconds).toBe(5);
  });

  it('averages the two middle winning times as the even median', () => {
    const runs = [120, 600, 300, 480].map((timeTicks, i) => makeRun({ timeTicks, id: `run-${i}` }));

    expect(statsByMap(runs, ['map-1'])[0]!.medianWinSeconds).toBe(6.5);
  });

  it('ignores demo runs', () => {
    expect(statsByMap([
      makeRun(),
      makeRun({ id: 'demo-run', won: false, source: 'demo' }),
      makeRun({ id: 'demo-win', source: 'demo', timeTicks: 60 }),
    ], ['map-1'])).toEqual([{
      mapId: 'map-1', runs: 1, wins: 1, winsByMembers: [0, 1, 0, 0, 0], medianWinSeconds: 5,
    }]);
  });

  it('ignores runs on maps not requested', () => {
    expect(statsByMap([
      makeRun(),
      makeRun({ id: 'other-map', mapId: 'map-2', won: false }),
    ], ['map-1'])).toEqual([{
      mapId: 'map-1', runs: 1, wins: 1, winsByMembers: [0, 1, 0, 0, 0], medianWinSeconds: 5,
    }]);
  });

  it('does not change the input array', () => {
    const runs = [
      makeRun({ id: 'slower', timeTicks: 600 }),
      makeRun({ id: 'faster', timeTicks: 120 }),
      makeRun({ id: 'loss', won: false }),
    ];
    const originalOrder = [...runs];

    statsByMap(runs, ['map-1']);

    expect(runs).toEqual(originalOrder);
    expect(runs[0]).toBe(originalOrder[0]);
    expect(runs[1]).toBe(originalOrder[1]);
    expect(runs[2]).toBe(originalOrder[2]);
  });
});