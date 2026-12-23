import { describe, expect, it } from 'vitest';
import type { Rect } from '../src/maps/types';
import { SIM } from '../src/config';
import { hashState } from '../src/sim/hash';
import { createState } from '../src/sim/sim';
import { Stepper, fire, go, guardAt, makeMap, place } from './helpers';

// Every distance and duration is derived from SIM, so tuning does not break the tests.

type Point = [x: number, y: number];

const VISION = SIM.guardVisionRange;
const RANGE = SIM.memberShotRange;
const SETTLE = SIM.memberSettleTicks;
const INTERVAL = SIM.memberFireIntervalTicks;
/** Locked on tick 1, then guardAimTicks more ticks. */
const DEATH_TICK = 1 + SIM.guardAimTicks;

const degreesOf = (cos: number): number => (Math.acos(cos) * 180) / Math.PI;
const VISION_CONE = degreesOf(SIM.guardConeCos);
const HOLD_CONE = degreesOf(SIM.holdConeCos);
const TURN = degreesOf(SIM.guardTurnCos);

const GUARD = { x: 800, y: 450 };
/** Out of the guard's vision range. */
const AWAY: Point = [GUARD.x - VISION - 100, GUARD.y];
/** Behind the guard's back. */
const BEHIND: Point = [GUARD.x + 100, GUARD.y];

/** A point in front of the guard, at an angle from its facing. */
function front(distance: number, degrees = 0): Point {
  const a = (degrees * Math.PI) / 180;
  return [GUARD.x - distance * Math.cos(a), GUARD.y + distance * Math.sin(a)];
}

/** Members in an empty room with one guard that looks left. */
function duel(positions: Point[], walls: Rect[] = []): Stepper {
  const state = createState(makeMap({ guards: [guardAt(GUARD.x, GUARD.y)], walls }), positions.length);
  positions.forEach(([x, y], i) => place(state, i, x, y));
  return new Stepper(state);
}

const SHOOTER = { x: 400, y: 450 };

/** Members at SHOOTER facing right, and guards that look away from them. */
function gallery(guards: Point[], walls: Rect[] = [], members = 1): Stepper {
  const state = createState(
    makeMap({ spawn: SHOOTER, walls, guards: guards.map(([x, y]) => guardAt(x, y, 1, 0)) }),
    members,
  );
  for (const m of state.members) {
    m.dirX = 1;
    m.dirY = 0;
  }
  return new Stepper(state);
}

/** A point at a distance straight ahead of the shooter, moved sideways by `aside`. */
const ahead = (distance: number, aside = 0): Point => [SHOOTER.x + distance, SHOOTER.y + aside];
const wallAhead = (distance: number): Rect => ({ x: SHOOTER.x + distance, y: 400, w: 20, h: 100 });
const shootRight = () => [fire(1500, SHOOTER.y)];

describe('guard vision', () => {
  /** Is a member at this distance and angle locked on the first tick? */
  const sees = (distance: number, degrees: number, walls: Rect[] = []): boolean =>
    duel([front(distance, degrees)], walls).run(1).events('lock').length === 1;

  it('reaches guardVisionRange and no further', () => {
    expect(sees(VISION, 0)).toBe(true);
    expect(sees(VISION + 1, 0)).toBe(false);
  });

  it('covers the cone and nothing outside it', () => {
    const d = VISION / 2;
    expect([sees(d, VISION_CONE - 1), sees(d, 1 - VISION_CONE)]).toEqual([true, true]);
    expect([sees(d, VISION_CONE + 1), sees(d, -VISION_CONE - 1), sees(50, 180)]).toEqual([false, false, false]);
  });

  it('is blocked by walls', () => {
    const x = GUARD.x - VISION / 4;
    expect(sees(VISION / 2, 0, [{ x, y: 440, w: 20, h: 20 }])).toBe(false);
    expect(sees(VISION / 2, 0, [{ x, y: 460, w: 20, h: 20 }])).toBe(true);
  });
});

describe('guard lock-on', () => {
  it('shows the lock first and kills after exactly guardAimTicks more ticks', () => {
    const s = duel([front(VISION / 2)]).run(1);
    expect(s.events('lock')).toMatchObject([{ tick: 1, guard: 0, member: 0 }]);
    expect(s.state.guards[0]).toMatchObject({ mode: 'locked', target: 0, timer: 0 });

    s.run(SIM.guardAimTicks - 1);
    expect(s.state.members[0]!.alive).toBe(true);
    expect(s.state.guards[0]!.timer).toBe(SIM.guardAimTicks - 1);
    expect(s.events('shot')).toEqual([]);

    s.run(1);
    expect(s.state.members[0]!.alive).toBe(false);
    expect(s.events('shot')).toMatchObject([{ tick: DEATH_TICK, by: 'guard', index: 0, hit: true }]);
    expect(s.events('memberDied')).toMatchObject([{ tick: DEATH_TICK, member: 0, by: 0 }]);
  });

  it('chooses the nearest visible member', () => {
    const near = front(VISION * 0.3);
    const far = front(VISION * 0.6);
    expect(duel([far, near]).run(1).state.guards[0]!.target).toBe(1);
    expect(duel([near, far]).run(1).state.guards[0]!.target).toBe(0);
  });

  it('does not choose a nearer member that it cannot see', () => {
    expect(duel([BEHIND, front(VISION * 0.6)]).run(1).state.guards[0]!.target).toBe(1);
  });

  it('does not choose dead members', () => {
    const s = duel([front(VISION * 0.3), front(VISION * 0.6)]);
    s.state.members[0]!.alive = false;
    expect(s.run(1).state.guards[0]!.target).toBe(1);
  });

  it('chooses the lowest index on a tie', () => {
    const x = GUARD.x - VISION / 2;
    expect(duel([[x, 420], [x, 480]]).run(1).state.guards[0]!.target).toBe(0);
    expect(duel([[x, 480], [x, 420]]).run(1).state.guards[0]!.target).toBe(0);
  });

  it('ignores a nearer newcomer while locked, then turns to it', () => {
    const s = duel([front(VISION * 0.6), BEHIND]).run(2);
    place(s.state, 1, ...front(VISION * 0.2));
    s.run(DEATH_TICK - 2);
    expect(s.events('lock')).toHaveLength(1);
    expect(s.events('memberDied')).toMatchObject([{ tick: DEATH_TICK, member: 0 }]);
    expect(s.state.members[1]!.alive).toBe(true);

    s.run(DEATH_TICK);
    expect(s.events('lock')[1]).toMatchObject({ tick: DEATH_TICK + 1, member: 1 });
    expect(s.events('memberDied')[1]).toMatchObject({ tick: DEATH_TICK * 2, member: 1 });
  });

  it('faces its target and follows it out of the cone', () => {
    const s = duel([front(VISION / 2)]).run(2);
    place(s.state, 0, GUARD.x + VISION * 0.3, GUARD.y + VISION * 0.4);
    s.run(1);
    expect(s.state.guards[0]!.mode).toBe('locked');
    expect(s.state.guards[0]!.dirX).toBeCloseTo(0.6, 9);
    expect(s.state.guards[0]!.dirY).toBeCloseTo(0.8, 9);
    s.run(DEATH_TICK - 3);
    expect(s.events('memberDied')).toMatchObject([{ tick: DEATH_TICK }]);
  });

  it('loses the target behind a wall', () => {
    const [x, y] = front(VISION / 2);
    // The wall starts right below the line of sight, so a few steps down are enough.
    const s = duel([[x, y]], [{ x: x + 40, y: y + 5, w: 20, h: 400 }]);
    s.run(DEATH_TICK, () => [go(x, y + 300)]);
    expect(s.events('lock')).toHaveLength(1);
    expect(s.events('shot')).toEqual([]);
    expect(s.state.members[0]!.alive).toBe(true);
    expect(s.state.guards[0]!.target).toBe(-1);
  });

  it('loses the target out of range', () => {
    const s = duel([front(VISION - SIM.memberSpeed - 1)]).run(DEATH_TICK, () => [go(0, GUARD.y)]);
    expect(s.events('lock')).toHaveLength(1);
    expect(s.state.members[0]!.alive).toBe(true);
  });

  it('starts the timer again after losing the target', () => {
    const s = duel([front(VISION / 2)]).run(SIM.guardAimTicks);
    place(s.state, 0, ...AWAY);
    s.run(1);
    expect(s.state.guards[0]).toMatchObject({ mode: 'linger', target: -1 });
    place(s.state, 0, ...front(VISION / 2));
    s.run(1);
    expect(s.state.guards[0]).toMatchObject({ mode: 'locked', target: 0, timer: 0 });
    s.run(SIM.guardAimTicks - 1);
    expect(s.state.members[0]!.alive).toBe(true);
    s.run(1);
    expect(s.state.members[0]!.alive).toBe(false);
  });
});

describe('guard lingering', () => {
  const offset = VISION_CONE * 0.8;

  /** A guard that has turned to a target beside its post facing and just lost it. */
  function lost(): Stepper {
    const s = duel([front(VISION / 2, offset)]).run(2);
    place(s.state, 0, ...AWAY);
    return s.run(1);
  }

  it('keeps the facing for guardLingerTicks, then turns back to the post at a fixed speed', () => {
    const s = lost();
    const g = s.state.guards[0]!;
    const { dirX, dirY } = g;
    expect(dirX).toBeCloseTo(-Math.cos((offset * Math.PI) / 180), 9);
    for (let i = 1; i < SIM.guardLingerTicks; i++) {
      s.run(1);
      expect(g).toMatchObject({ mode: 'linger', dirX, dirY });
    }
    s.run(1);
    expect(g).toMatchObject({ mode: 'watch', dirX, dirY });

    let ticks = 0;
    while (g.dirX !== -1 && ticks < 200) {
      const before = { x: g.dirX, y: g.dirY };
      s.run(1);
      ticks += 1;
      expect(before.x * g.dirX + before.y * g.dirY).toBeGreaterThanOrEqual(SIM.guardTurnCos - 1e-12);
      expect(Math.hypot(g.dirX, g.dirY)).toBeCloseTo(1, 12);
    }
    expect(g.dirY).toBeCloseTo(0, 12);
    expect(Math.abs(ticks - offset / TURN)).toBeLessThanOrEqual(1);
  });

  it('locks on a new target in the direction it is watching', () => {
    const s = lost().run(5);
    expect(s.state.guards[0]!.mode).toBe('linger');
    place(s.state, 0, ...front(VISION / 2, offset + VISION_CONE / 2));
    s.run(1);
    expect(s.state.guards[0]).toMatchObject({ mode: 'locked', target: 0, timer: 0 });
  });
});

describe('guard patrol', () => {
  const top = 300;
  const bottom = 460;
  const wait = Math.ceil(90 / TURN) + 10;
  const walk = Math.ceil((bottom - top) / SIM.guardPatrolSpeed);

  /** The guard walks down along x = 800, looks left at the top and right at the bottom. */
  function patrol(): Stepper {
    const spec = {
      ...guardAt(GUARD.x, top),
      patrol: [
        { x: GUARD.x, y: top, faceX: -1, faceY: 0, wait },
        { x: GUARD.x, y: bottom, faceX: 1, faceY: 0, wait },
      ],
    };
    const state = createState(makeMap({ guards: [spec] }), 1);
    place(state, 0, ...AWAY);
    return new Stepper(state);
  }

  it('walks to every stop, waits, faces the given way and returns', () => {
    const s = patrol();
    const g = s.state.guards[0]!;
    const visits: { y: number; ticks: number; dirX: number }[] = [];
    const total = Math.round((wait + walk) * 4 + wait / 2);
    expect(total).toBeLessThan(SIM.roundTicks);
    for (let i = 0; i < total; i++) {
      const before = { x: g.x, y: g.y };
      s.run(1);
      expect(Math.hypot(g.x - before.x, g.y - before.y)).toBeLessThanOrEqual(SIM.guardPatrolSpeed + 1e-9);
      if (g.y !== top && g.y !== bottom) continue;
      const last = visits.at(-1);
      if (last?.y === g.y) {
        last.ticks += 1;
        last.dirX = g.dirX;
      } else visits.push({ y: g.y, ticks: 1, dirX: g.dirX });
    }
    expect(visits.map((v) => v.y)).toEqual([top, bottom, top, bottom, top]);
    for (const v of visits.slice(1, -1)) {
      // The arrival tick is a walking tick.
      expect(v.ticks).toBe(wait + 1);
      expect(v.dirX).toBeCloseTo(v.y === top ? -1 : 1, 9);
    }
  });

  it('stands still while locked and lingering, then finishes the walk', () => {
    const s = patrol().run(wait + Math.floor(walk / 2));
    const g = s.state.guards[0]!;
    const { x, y } = g;
    expect(g.mode).toBe('watch');
    expect(y).toBeGreaterThan(top);
    expect(y).toBeLessThan(bottom);

    place(s.state, 0, g.x + g.dirX * (VISION / 2), g.y + g.dirY * (VISION / 2));
    s.run(5);
    expect(g).toMatchObject({ mode: 'locked', x, y });
    place(s.state, 0, ...AWAY);
    s.run(SIM.guardLingerTicks);
    expect(g).toMatchObject({ mode: 'linger', x, y });
    s.run(Math.ceil(walk / 2) + 5);
    expect(g).toMatchObject({ mode: 'watch', x: GUARD.x, y: bottom });
  });
});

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
    const state = createState(makeMap({ site }), positions.length);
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
    const map = makeMap({ site, guards: [guardAt(900, 450)] });
    const s = new Stepper(createState(map, 2));
    place(s.state, 0, ...ON);
    place(s.state, 1, 900 - VISION / 2, 450);
    s.run(SIM.captureTicks);
    expect(s.events('memberDied')).toMatchObject([{ member: 1 }]);
    expect(s.state.outcome).toBe('won');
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
