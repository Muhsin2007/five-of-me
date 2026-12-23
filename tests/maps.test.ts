import { describe, expect, it } from 'vitest';
import { routeProblems } from '../scripts/routes';
import { HUD } from '../src/config';
import { MAPS } from '../src/maps';
import type { GuardKind, GuardSpec, MapData } from '../src/maps/types';
import { validateMap } from '../src/maps/validate';
import { kindOf } from '../src/sim/kinds';
import { guardAt, makeMap } from './helpers';

const GUARDS = [guardAt(800, 200), guardAt(800, 400), guardAt(800, 600), guardAt(800, 800), guardAt(1100, 700)];
/** A small map that follows every rule. Each broken map below changes one thing. */
const FINE = makeMap({ guards: GUARDS, walls: [{ x: 400, y: 300, w: 50, h: 300 }] });

const TWO_SITES = [{ x: 1500, y: 100, r: 50 }, { x: 1500, y: 800, r: 50 }];

/** The guards with other properties for the first one. */
const first = (change: Partial<GuardSpec>): GuardSpec[] => [{ ...GUARDS[0]!, ...change }, ...GUARDS.slice(1)];
const stop = (x: number, y: number) => ({ x, y, faceX: -1, faceY: 0, wait: 60 });

describe('the maps of the game', () => {
  it.each(MAPS.map((map) => [map.id, map] as const))('%s follows every rule', (_, map) => {
    expect(validateMap(map)).toEqual([]);
  });

  it.each(MAPS.map((map) => [map.id, map] as const))('the bots can walk every route on %s', (_, map) => {
    expect(routeProblems(map)).toEqual([]);
  });

  it('are nine, with their own ids and names', () => {
    expect(MAPS).toHaveLength(9);
    expect(new Set(MAPS.map((map) => map.id)).size).toBe(9);
    expect(new Set(MAPS.map((map) => map.name)).size).toBe(9);
  });

  it('introduce one new kind at a time, and end with two sites', () => {
    const kinds = MAPS.map((map) => [...new Set(map.guards.map(kindOf))].sort());
    expect(kinds).toEqual([
      ['sentry'], ['sentry'], ['sentry'], ['sentry', 'shield'], ['sentry'],
      ['sentry', 'shield', 'sniper'], ['scout', 'sentry'],
      ['scout', 'sentry', 'shield', 'sniper'], ['scout', 'sentry', 'shield', 'sniper'],
    ]);
    expect(MAPS.map((map) => map.sites.length)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 2]);
  });

  it('are as large as the screen', () => {
    for (const map of MAPS) expect([map.width, map.height], map.id).toEqual([1600, 900]);
  });
});

describe('validateMap', () => {
  it('accepts a map that follows every rule', () => {
    expect(validateMap(FINE)).toEqual([]);
  });

  it.each<[string, Partial<MapData>, string[]]>([
    ['the spawn at the edge', { spawn: { x: 15, y: 450 } },
      ['The spawn is not inside the map', 'A member cannot walk from the spawn to the site']],
    ['the site over the edge', { sites: [{ x: 1500, y: 49, r: 50 }] }, ['The circle of the site is not completely inside the map']],
    ['a guard at the edge', { guards: first({ x: 1583 }) }, ['Guard 1 is not inside the map']],
    ['a patrol stop at the edge', { guards: first({ patrol: [stop(1200, 200), stop(1200, 17)] }) },
      ['Patrol stop 2 of guard 1 is not inside the map']],
    ['a wall over the spawn', { walls: [{ x: 115, y: 400, w: 40, h: 100 }] },
      ['The spawn overlaps a wall', 'A member cannot walk from the spawn to the site']],
    ['a wall over the site centre', { walls: [{ x: 1515, y: 90, w: 20, h: 40 }] }, ['The centre of the site overlaps a wall']],
    ['a wall over a guard', { walls: [{ x: 1117, y: 650, w: 40, h: 100 }] }, ['Guard 5 overlaps a wall']],
    ['a wall over a patrol stop', {
      guards: first({ patrol: [stop(800, 200), stop(900, 200)] }), walls: [{ x: 917, y: 150, w: 40, h: 100 }],
    }, ['Patrol stop 2 of guard 1 overlaps a wall', 'The patrol of guard 1 crosses a wall']],
    ['a wall across a patrol', {
      guards: first({ patrol: [stop(800, 200), stop(1000, 200)] }), walls: [{ x: 890, y: 100, w: 20, h: 200 }],
    }, ['The patrol of guard 1 crosses a wall']],
    ['a patrol that brushes a corner', {
      guards: first({ patrol: [stop(800, 200), stop(1000, 200)] }), walls: [{ x: 890, y: 217, w: 20, h: 40 }],
    }, ['The patrol of guard 1 crosses a wall']],
    ['a wall between a post and the first stop', {
      guards: first({ patrol: [stop(1000, 200), stop(1000, 300)] }), walls: [{ x: 890, y: 100, w: 20, h: 200 }],
    }, ['The patrol of guard 1 crosses a wall']],
    ['a guard that sees the spawn', { guards: first({ x: 500, y: 450 }), walls: [] },
      ['Guard 1 sees the spawn at the start of a round']],
    ['a Shield that sees the spawn', { guards: first({ x: 500, y: 450, kind: 'shield' }), walls: [] },
      ['Guard 1 sees the spawn at the start of a round']],
    ['a Sniper that sees the spawn from far away', { guards: first({ x: 990, y: 450, kind: 'sniper' }), walls: [] },
      ['Guard 1 sees the spawn at the start of a round']],
    ['a Scout that sees the spawn', { guards: first({ x: 500, y: 450, kind: 'scout' }), walls: [] },
      ['Guard 1 sees the spawn at the start of a round']],
    ['a site behind walls', { walls: [{ x: 600, y: 0, w: 50, h: 900 }] }, ['A member cannot walk from the spawn to the site']],
    ['a gap that is too narrow', { walls: [{ x: 600, y: 0, w: 50, h: 430 }, { x: 600, y: 461, w: 50, h: 439 }] },
      ['A member cannot walk from the spawn to the site']],
    ['two guards', { guards: GUARDS.slice(3) }, ['The number of guards is 2, not 3 to 6']],
    ['seven guards', { guards: [...GUARDS, guardAt(1300, 700), guardAt(1300, 800)] }, ['The number of guards is 7, not 3 to 6']],
    ['no site', { sites: [] }, ['The number of sites is 0, not 1 or 2']],
    ['three sites', { sites: [...TWO_SITES, { x: 1300, y: 100, r: 50 }] }, ['The number of sites is 3, not 1 or 2']],
    ['sites that touch', { sites: [{ x: 1400, y: 100, r: 50 }, { x: 1500, y: 100, r: 50 }] }, ['The two sites overlap']],
    ['a second site over the edge', { sites: [TWO_SITES[0]!, { x: 1500, y: 851, r: 50 }] },
      ['The circle of site 2 is not completely inside the map']],
    ['a wall over the centre of the second site', { sites: TWO_SITES, walls: [{ x: 1515, y: 790, w: 20, h: 40 }] },
      ['The centre of site 2 overlaps a wall']],
    ['a second site behind walls', {
      sites: TWO_SITES, walls: [{ x: 1430, y: 700, w: 20, h: 200 }, { x: 1430, y: 700, w: 170, h: 20 }],
    }, ['A member cannot walk from the spawn to site 2']],
    ['a guard of an unknown kind', { guards: first({ kind: 'dragon' as GuardKind }) }, ['Guard 1 is of the unknown kind dragon']],
    ['a guard without a direction', { guards: first({ faceX: 0, faceY: 0 }) }, ['Guard 1 has no facing direction']],
    ['a patrol stop without a direction', {
      guards: first({ patrol: [stop(800, 200), { ...stop(900, 200), faceX: 0 }] }),
    }, ['Patrol stop 2 of guard 1 has no facing direction']],
    ['a wall under the timer', { walls: [{ x: HUD.timer.x - 40, y: 0, w: 50, h: 20 }] }, ['A wall is hidden under the timer']],
    ['a wall under the counters', { walls: [{ x: 300, y: 0, w: 50, h: 40 }] }, ['A wall is hidden under the counters']],
    ['a wall under the champion line', { walls: [{ x: 300, y: 70, w: 50, h: 100 }] }, ['A wall is hidden under the champion']],
    ['a wall under the pause button', { walls: [{ x: 1570, y: 0, w: 30, h: 20 }] }, ['A wall is hidden under the pause']],
    ['a guard under the timer', { guards: first({ x: 800, y: 106 }) }, ['Guard 1 is hidden under the timer']],
    ['a guard under the counters', { guards: first({ x: 200, y: 30, faceX: 1 }) }, ['Guard 1 is hidden under the counters']],
    ['a guard under the pause button', { guards: first({ x: 1550, y: 50 }) }, ['Guard 1 is hidden under the pause']],
    ['a patrol under the timer', { guards: first({ patrol: [stop(600, 60), stop(1000, 60)] }) },
      ['Guard 1 is hidden under the timer']],
  ])('finds %s', (_, change, problems) => {
    expect(validateMap({ ...FINE, ...change })).toEqual(problems);
  });

  it('accepts three guards, six guards and two sites', () => {
    expect(validateMap({ ...FINE, guards: GUARDS.slice(2) })).toEqual([]);
    expect(validateMap({ ...FINE, guards: [...GUARDS, guardAt(1300, 700)] })).toEqual([]);
    expect(validateMap({ ...FINE, sites: TWO_SITES })).toEqual([]);
  });

  it('accepts a gap that is just wide enough, and a wall that only touches', () => {
    expect(validateMap({ ...FINE, walls: [{ x: 600, y: 0, w: 50, h: 430 }, { x: 600, y: 470, w: 50, h: 430 }] })).toEqual([]);
    expect(validateMap({ ...FINE, walls: [{ x: 116, y: 400, w: 40, h: 100 }] })).toEqual([]);
    expect(validateMap({ ...FINE, walls: [{ x: 690, y: 90, w: 220, h: 30 }] })).toEqual([]);
  });
});
