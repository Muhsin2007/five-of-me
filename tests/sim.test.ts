import { describe, expect, it } from 'vitest';
import type { Rect } from '../src/maps/types';
import { SIM } from '../src/config';
import { hashState } from '../src/sim/hash';
import { createState } from '../src/sim/sim';
import { Stepper, fire, go, guardAt, makeMap, place } from './helpers';
import {
  BEHIND, DEATH_TICK, GUARD, HOLD_CONE, INTERVAL, RANGE, SETTLE, SHOOTER, VISION,
  ahead, duel, front, gallery, shootRight, wallAhead, type Point,
} from './rooms';

describe('member movement', () => {
  const longWalk = Math.ceil(700 / SIM.memberSpeed);
  const wall: Rect = { x: 500, y: 300, w: 10, h: 300 };
  const touching = wall.x - SIM.memberRadius;

  it('walks at memberSpeed, faces the cursor and stops close to it', () => {
    const s = gallery([]).run(10, () => [go(800, 450)]);
    const m = s.state.members[0]!;
    expect(m.x).toBeCloseTo(SHOOTER.x + 10 * SIM.memberSpeed, 9);
    expect(m).toMatchObject({ y: 450, dirX: 1, dirY: 0, stillTicks: 0 });

    s.run(longWalk, () => [go(800, 450)]);
    expect(Math.abs(800 - m.x)).toBeLessThanOrEqual(SIM.memberStopDistance);
    const { x, stillTicks } = m;
    s.run(5, () => [go(800, 450)]);
    expect(m).toMatchObject({ x, stillTicks: stillTicks + 5 });
  });

  it('does not walk through a wall', () => {
    const m = gallery([], [wall]).run(longWalk, () => [go(800, 450)]).state.members[0]!;
    expect(m.x).toBeCloseTo(touching, 6);
    expect(m.y).toBeCloseTo(450, 6);
  });

  it('slides along a wall and around its end', () => {
    const s = gallery([], [wall]);
    const m = s.state.members[0]!;
    let touched = 0;
    for (let i = 0; i < longWalk * 2; i++) {
      s.run(1, () => [go(800, 800)]);
      if (m.y <= wall.y + wall.h) {
        expect(m.x).toBeLessThanOrEqual(touching + 1e-9);
        if (m.x > touching - 1e-9) touched += 1;
      }
    }
    expect(touched).toBeGreaterThan(2);
    expect(Math.hypot(800 - m.x, 800 - m.y)).toBeLessThanOrEqual(SIM.memberStopDistance);
  });

  it('stays inside the map', () => {
    const s = gallery([]).run(longWalk * 2, () => [go(-500, -500)]);
    expect(s.state.members[0]).toMatchObject({ x: SIM.memberRadius, y: SIM.memberRadius });
  });

  it('passes through other members and guards', () => {
    const s = gallery([[600, 450]], [], 2);
    place(s.state, 1, 500, 450);
    s.run(longWalk, () => [go(800, 450)]);
    expect(s.state.members[0]!.x).toBeGreaterThan(700);
    expect(s.state.members[0]!.y).toBe(450);
    expect(s.state.members[1]).toMatchObject({ x: 500, y: 450 });
  });
});

describe('member shooting', () => {
  it('needs the settle time, then repeats at the fire interval', () => {
    const s = gallery([]).run(SETTLE + 3 * INTERVAL, shootRight);
    expect(s.events('shot').map((e) => e.tick)).toEqual([0, 1, 2, 3].map((n) => SETTLE + n * INTERVAL));
  });

  it('counts standing without firing as settling', () => {
    const s = gallery([]).run(SETTLE).run(1, shootRight);
    expect(s.events('shot').map((e) => e.tick)).toEqual([SETTLE + 1]);
  });

  it('needs the settle time again after a single step', () => {
    const s = gallery([]).run(20).run(1, () => [go(800, 450)]).run(SETTLE, shootRight);
    expect(s.events('shot').map((e) => e.tick)).toEqual([21 + SETTLE]);
  });

  it('never moves and shoots on the same tick', () => {
    const s = gallery([]);
    const m = s.state.members[0]!;
    const cycle = 10 + SETTLE + INTERVAL;
    let shots = 0;
    for (let i = 0; i < cycle * 6; i++) {
      const { x, y } = m;
      const shooting = i % cycle >= 10;
      s.run(1, () => [{ x: 1500, y: 450, fire: shooting }]);
      const shot = s.state.events.some((e) => e.type === 'shot');
      if (shot) shots += 1;
      if (shooting) expect(m).toMatchObject({ x, y });
      else expect(shot).toBe(false);
    }
    expect(shots).toBe(12);
    expect(m.x).toBeCloseTo(SHOOTER.x + 60 * SIM.memberSpeed, 6);
  });

  it('kills the guard it aims at', () => {
    const s = gallery([ahead(RANGE / 2)]).run(SETTLE, shootRight);
    expect(s.state.guards[0]!.alive).toBe(false);
    expect(s.state.kills).toBe(1);
    expect(s.events('guardDied')).toMatchObject([{ tick: SETTLE, guard: 0, by: 0 }]);
    expect(s.events('shot')).toMatchObject([{ by: 'member', index: 0, hit: true, x1: 400, y1: 450 }]);
  });

  it('kills only the first guard on the line, whatever its index', () => {
    const s = gallery([ahead(RANGE * 0.8), ahead(RANGE * 0.4)]).run(SETTLE, shootRight);
    expect(s.state.guards.map((g) => g.alive)).toEqual([true, false]);
  });

  it('misses when the ray passes beside the guard', () => {
    const kills = (aside: number) => gallery([ahead(RANGE / 2, aside)]).run(SETTLE, shootRight).state.kills;
    expect([kills(SIM.guardRadius - 1), kills(SIM.guardRadius + 1)]).toEqual([1, 0]);
  });

  it('is stopped by walls', () => {
    const s = gallery([ahead(RANGE * 0.7)], [wallAhead(RANGE * 0.3)]).run(SETTLE, shootRight);
    expect(s.state.kills).toBe(0);
    expect(s.events('shot')).toMatchObject([{ hit: false, y2: 450 }]);
    expect(s.events('shot')[0]!.x2).toBeCloseTo(SHOOTER.x + RANGE * 0.3, 9);
  });

  it('reaches memberShotRange and no further', () => {
    const shootAt = (distance: number) => gallery([ahead(distance)]).run(SETTLE, shootRight);
    expect(shootAt(RANGE + SIM.guardRadius - 1).state.kills).toBe(1);
    const miss = shootAt(RANGE + SIM.guardRadius + 1);
    expect(miss.state.kills).toBe(0);
    expect(miss.events('shot')).toMatchObject([{ hit: false, x2: SHOOTER.x + RANGE }]);
  });

  it('cannot reach a guard from outside its vision', () => {
    const s = duel([front(VISION + 0.01)]).run(SETTLE + INTERVAL, () => [fire(GUARD.x, GUARD.y)]);
    expect(s.events('lock')).toEqual([]);
    expect(s.events('shot').length).toBeGreaterThan(0);
    expect(s.state.kills).toBe(0);
  });

  it('does not hurt or stop at team mates', () => {
    const s = gallery([ahead(RANGE * 0.6)], [], 2);
    place(s.state, 1, ...ahead(RANGE * 0.3));
    s.run(SETTLE, shootRight);
    expect(s.state.members.map((m) => m.alive)).toEqual([true, true]);
    expect(s.state.kills).toBe(1);
  });

  it('wins the duel when both shoot on the same tick, and loses one tick later', () => {
    /** Step to and fro until `moving` ticks have passed, then stop and fire. */
    function fight(moving: number): Stepper {
      const s = duel([front(Math.min(VISION, RANGE) / 2)]);
      s.run(moving, (state) => [go(state.tick % 2 ? 0 : 1500, GUARD.y)]);
      return s.run(DEATH_TICK - moving, () => [fire(GUARD.x, GUARD.y)]);
    }
    const even = fight(DEATH_TICK - SETTLE).state;
    expect([even.members[0]!.alive, even.guards[0]!.alive]).toEqual([true, false]);
    const late = fight(DEATH_TICK - SETTLE + 1).state;
    expect([late.members[0]!.alive, late.guards[0]!.alive]).toEqual([false, true]);
  });
});

describe('a clone that outlives its recording', () => {
  const hold = () => [null];

  it('announces it once and stands still with its last facing', () => {
    const s = gallery([]).run(20, () => [go(800, 600)]);
    const m = s.state.members[0]!;
    const { x, y, dirX, dirY } = m;
    s.run(50, hold);
    expect(m).toMatchObject({ x, y, dirX, dirY, holding: true, alive: true });
    expect(s.events('hold')).toMatchObject([{ tick: 21, member: 0 }]);
    expect(s.events('shot')).toEqual([]);
  });

  it('shoots a guard in front of it after the settle time', () => {
    const s = gallery([ahead(RANGE / 2)]).run(5, () => [go(1500, 450)]).run(SETTLE + 5, hold);
    expect(s.events('guardDied')).toMatchObject([{ tick: 5 + SETTLE, guard: 0, by: 0 }]);
  });

  it('respects the fire interval', () => {
    const s = gallery([ahead(RANGE * 0.4), ahead(RANGE * 0.7, 5)]).run(SETTLE + INTERVAL + 5, hold);
    expect(s.events('guardDied').map((e) => e.tick)).toEqual([SETTLE, SETTLE + INTERVAL]);
  });

  it('only watches a narrow cone', () => {
    const kills = (degrees: number): number => {
      const a = (degrees * Math.PI) / 180;
      const at = ahead((RANGE / 2) * Math.cos(a), (RANGE / 2) * Math.sin(a));
      return gallery([at]).run(SETTLE + 5, hold).state.kills;
    };
    expect([kills(HOLD_CONE - 1), kills(1 - HOLD_CONE)]).toEqual([1, 1]);
    expect([kills(HOLD_CONE + 1), kills(-HOLD_CONE - 1), kills(90)]).toEqual([0, 0, 0]);
  });

  it('does not shoot through walls or beyond the shot range', () => {
    const blocked = gallery([ahead(RANGE * 0.7)], [wallAhead(RANGE * 0.3)]).run(SETTLE + 5, hold);
    const far = gallery([ahead(RANGE + SIM.guardRadius + 1)]).run(SETTLE + 5, hold);
    expect([...blocked.events('shot'), ...far.events('shot')]).toEqual([]);
  });

  it('does not hold after death', () => {
    const s = duel([front(VISION / 2), BEHIND]).run(DEATH_TICK).run(5, hold);
    expect(s.state.members[0]).toMatchObject({ alive: false, holding: false });
    expect(s.events('hold')).toEqual([]);
  });
});

describe('capture and outcome', () => {
  const site = { x: 1000, y: 450, r: 80 };
  const ON: Point = [site.x, site.y];
  const OFF: Point = [200, 200];
  const half = Math.floor(SIM.captureTicks / 2);

  function room(positions: Point[]): Stepper {
    const state = createState(makeMap({ sites: [site] }), positions.length);
    positions.forEach(([x, y], i) => place(state, i, x, y));
    return new Stepper(state);
  }

  it('wins after captureTicks on the site', () => {
    const s = room([ON]).run(SIM.captureTicks - 1);
    expect(s.state).toMatchObject({ outcome: 'running', capture: SIM.captureTicks - 1, capturing: true });
    s.run(1);
    expect(s.state).toMatchObject({ outcome: 'won', capture: SIM.captureTicks });
  });

  it('counts a member whose centre is inside the radius', () => {
    expect(room([[site.x + site.r, site.y]]).run(1).state.capture).toBe(1);
    expect(room([[site.x + site.r + 0.5, site.y]]).run(1).state.capture).toBe(0);
  });

  it('is not faster with several members', () => {
    expect(room([ON, ON, ON]).run(half).state.capture).toBe(half);
  });

  it('adds up over separate visits of different members and does not decay', () => {
    const s = room([ON, OFF]).run(half);
    place(s.state, 0, ...OFF);
    s.run(100);
    expect(s.state).toMatchObject({ capture: half, capturing: false });
    place(s.state, 1, ...ON);
    s.run(SIM.captureTicks - half - 1);
    expect(s.state.outcome).toBe('running');
    s.run(1);
    expect(s.state.outcome).toBe('won');
  });

  it('ignores dead members on the site', () => {
    const s = room([ON, OFF]);
    s.state.members[0]!.alive = false;
    expect(s.run(10).state).toMatchObject({ capture: 0, capturing: false });
  });

  it('is won after the death of the live player', () => {
    // The guard looks at the live player while the clone captures behind its back.
    const map = makeMap({ sites: [site], guards: [guardAt(900, 450)] });
    const s = new Stepper(createState(map, 2));
    place(s.state, 0, ...ON);
    place(s.state, 1, 900 - VISION / 2, 450);
    s.run(SIM.captureTicks);
    expect(s.events('memberDied')).toMatchObject([{ member: 1 }]);
    expect(s.state.outcome).toBe('won');
  });

  describe('with two sites', () => {
    const other = { x: 1000, y: 800, r: 80 };
    const THERE: Point = [other.x, other.y];

    function rooms(positions: Point[]): Stepper {
      const state = createState(makeMap({ sites: [site, other] }), positions.length);
      positions.forEach(([x, y], i) => place(state, i, x, y));
      return new Stepper(state);
    }

    it('captures only while each of them holds somebody', () => {
      expect(rooms([ON, THERE]).run(half).state).toMatchObject({ capture: half, capturing: true });
      expect(rooms([ON, OFF]).run(half).state).toMatchObject({ capture: 0, capturing: false });
      expect(rooms([OFF, THERE]).run(half).state).toMatchObject({ capture: 0, capturing: false });
      expect(rooms([ON, ON, ON, ON, ON]).run(half).state).toMatchObject({ capture: 0, capturing: false });
    });

    it('shares the progress, does not lose it and wins as fast as with one site', () => {
      const s = rooms([ON, THERE, OFF]).run(half);
      place(s.state, 1, ...OFF);
      s.run(100);
      expect(s.state).toMatchObject({ capture: half, capturing: false });
      place(s.state, 0, ...THERE);
      place(s.state, 2, ...ON);
      s.run(SIM.captureTicks - half - 1);
      expect(s.state.outcome).toBe('running');
      expect(s.run(1).state).toMatchObject({ capture: SIM.captureTicks, outcome: 'won' });
    });

    it('stops when the member in one of them dies', () => {
      const s = rooms([ON, THERE]).run(half);
      s.state.members[1]!.alive = false;
      expect(s.run(100).state).toMatchObject({ capture: half, capturing: false });
    });

    it('is never won by one member alone, wherever it goes', () => {
      const s = rooms([ON]);
      for (let tick = 0; tick < SIM.roundTicks; tick++) {
        place(s.state, 0, ...(tick % 2 === 0 ? ON : THERE));
        s.run(1);
      }
      expect(s.state).toMatchObject({ capture: 0, outcome: 'lost' });
    });
  });

  it('is won when the capture ends on the last tick', () => {
    const s = room([OFF]).run(SIM.roundTicks - SIM.captureTicks);
    place(s.state, 0, ...ON);
    s.run(SIM.captureTicks);
    expect(s.state).toMatchObject({ tick: SIM.roundTicks, outcome: 'won' });
  });

  it('is lost when the capture would end one tick too late', () => {
    const s = room([OFF]).run(SIM.roundTicks - SIM.captureTicks + 1);
    place(s.state, 0, ...ON);
    s.run(SIM.captureTicks);
    expect(s.state).toMatchObject({ tick: SIM.roundTicks, capture: SIM.captureTicks - 1, outcome: 'lost' });
  });

  it('is lost when the time runs out', () => {
    const s = room([OFF]).run(SIM.roundTicks - 1);
    expect(s.state.outcome).toBe('running');
    expect(s.run(1).state.outcome).toBe('lost');
  });

  it('is lost when everyone is dead, not before', () => {
    const s = duel([front(VISION * 0.3), front(VISION * 0.6)]).run(DEATH_TICK);
    expect(s.state.members.map((m) => m.alive)).toEqual([false, true]);
    expect(s.state.outcome).toBe('running');
    s.run(DEATH_TICK);
    expect(s.state).toMatchObject({ outcome: 'lost', tick: 2 * DEATH_TICK });
  });

  it('stops the simulation', () => {
    const s = room([ON]).run(SIM.captureTicks);
    const before = hashState(s.state);
    s.run(10, () => [go(100, 100)]);
    expect(hashState(s.state)).toBe(before);
  });
});
