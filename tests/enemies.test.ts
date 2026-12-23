import { describe, expect, it } from 'vitest';
import { SIM } from '../src/config';
import type { GuardKind, GuardSpec, Rect } from '../src/maps/types';
import { KINDS } from '../src/sim/kinds';
import { createState } from '../src/sim/sim';
import type { Guard } from '../src/sim/types';
import { Stepper, fire, guardAt, makeMap, place } from './helpers';
import {
  AWAY, BEHIND, DEATH_TICK, GUARD, RANGE, TURN, VISION, VISION_CONE, degreesOf, duel, front, type Point,
} from './rooms';

const FRONT = degreesOf(SIM.shieldFrontCos);

/** The member fires at the middle of the first guard on the next tick, before any guard can react. */
function shootNow(s: Stepper, member = 0, at: { x: number; y: number } = GUARD): Stepper {
  Object.assign(s.state.members[member]!, { stillTicks: SIM.memberSettleTicks, cooldown: 0 });
  return s.run(1, (state) => state.members.map((_, i) => (i === member ? fire(at.x, at.y) : undefined)));
}

function turnGuard(g: Guard, degrees: number): void {
  g.dirX = Math.cos((degrees * Math.PI) / 180);
  g.dirY = Math.sin((degrees * Math.PI) / 180);
}

const angleOf = (g: Guard): number => (Math.atan2(g.dirY, g.dirX) * 180) / Math.PI;

describe('every kind', () => {
  it.each(KINDS)('%s dies from one hit from behind', (kind) => {
    const s = shootNow(duel([[GUARD.x + 200, GUARD.y]], [], kind));
    expect(s.state.guards[0]!.alive).toBe(false);
    expect(s.state.kills).toBe(1);
  });

  it.each(KINDS)('%s locks on to one target and ignores a nearer newcomer', (kind) => {
    const s = duel([front(VISION * 0.6), BEHIND], [], kind).run(2);
    place(s.state, 1, ...front(VISION * 0.2));
    s.run(20);
    expect(s.state.guards[0]).toMatchObject({ mode: 'locked', target: 0 });
    expect(s.events('lock')).toHaveLength(1);
  });

  it('without a kind a guard is a Sentry', () => {
    const plays = (kind?: GuardKind) => duel([front(VISION / 2)], [], kind).run(DEATH_TICK + 10).log;
    expect(plays()).toEqual(plays('sentry'));
  });
});

describe('Shield', () => {
  const shield = (...positions: Point[]) => duel(positions, [], 'shield');
  const blocks = (s: Stepper): boolean => {
    const { length } = s.events('blocked');
    expect(s.state.kills).toBe(1 - length);
    expect(s.state.guards[0]!.alive).toBe(length === 1);
    expect(s.events('shot')[0]!.hit).toBe(length === 0);
    return length === 1;
  };

  it('covers 75 degrees to each side of where it faces', () => {
    expect(FRONT).toBeCloseTo(75, 9);
  });

  it.each([25, 60, 200, RANGE])('blocks shots from its front and none from elsewhere, at a distance of %i', (distance) => {
    for (let degrees = -179; degrees <= 180; degrees += 3) {
      const at = Math.abs(degrees) === 75 ? degrees + 0.5 : degrees;
      expect(blocks(shootNow(shield(front(distance, at)))), `${at} degrees`).toBe(Math.abs(at) < 75);
    }
  });

  it.each([1, -1])('blocks a shot exactly on the limit, and not one just beyond it (side %i)', (side) => {
    const at = (cos: number) => {
      const s = shield([GUARD.x - 200, GUARD.y]);
      const g = s.state.guards[0]!;
      g.dirX = -cos;
      g.dirY = side * Math.sqrt(1 - cos * cos);
      return blocks(shootNow(s));
    };
    expect(at(SIM.shieldFrontCos)).toBe(true);
    expect(at(SIM.shieldFrontCos + 1e-9)).toBe(true);
    expect(at(SIM.shieldFrontCos - 1e-9)).toBe(false);
  });

  it('protects only what it covers while it turns', () => {
    // The member stands 61 degrees beside the facing: covered, but not seen. The Shield turns away from it.
    const start = 61;
    const results: boolean[] = [];
    for (let ticks = 0; ticks <= 10; ticks++) {
      const s = shield(front(200));
      const g = s.state.guards[0]!;
      turnGuard(g, 180 - start);
      Object.assign(g, { mode: 'alert', timer: 90, alertX: GUARD.x + 300, alertY: GUARD.y });
      s.run(ticks);
      expect(angleOf(g)).toBeCloseTo(180 - start - ticks * TURN, 6);
      results.push(blocks(shootNow(s)));
      expect(results.at(-1), `after ${ticks} ticks`).toBe(start + ticks * TURN < FRONT);
    }
    expect(new Set(results).size).toBe(2);
  });

  it('stops the shot at its edge, so whoever stands behind it is safe', () => {
    const guards = [guardAt(GUARD.x, GUARD.y, -1, 0, 'shield'), guardAt(GUARD.x + 60, GUARD.y, 1)];
    const s = new Stepper(createState(makeMap({ guards }), 1));
    place(s.state, 0, ...front(200));
    shootNow(s);
    const x = GUARD.x - SIM.guardRadius;
    expect(s.log.slice(0, 2)).toMatchObject([
      { type: 'shot', by: 'member', index: 0, hit: false, x2: x, y2: GUARD.y },
      { type: 'blocked', guard: 0, by: 0, x, y: GUARD.y },
    ]);
    expect(s.state.guards.map((g) => g.alive)).toEqual([true, true]);
  });

  it('does not notice a shot that a wall stops', () => {
    const s = shootNow(duel([front(200)], [{ x: GUARD.x - 100, y: 400, w: 20, h: 100 }], 'shield'));
    expect(s.events('shot')).toHaveLength(1);
    expect(s.events('blocked')).toEqual([]);
  });

  it('cannot be tricked by somebody who touches it and fires past the edge', () => {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [x, y] = front(SIM.guardRadius - 5);
      expect(blocks(shootNow(shield([x, y]), 0, { x: x + 300 * dx, y: y + 300 * dy }))).toBe(true);
    }
  });

  it('is not beaten from the front, and shoots back like a Sentry', () => {
    const s = shield(front(200)).run(DEATH_TICK, () => [fire(GUARD.x, GUARD.y)]);
    expect(s.events('blocked').length).toBeGreaterThan(0);
    expect(s.events('guardDied')).toEqual([]);
    expect(s.events('memberDied')).toMatchObject([{ tick: DEATH_TICK }]);
  });

  it('faces its target, which opens its back and its sides for somebody else', () => {
    for (const degrees of [80, -80, 90, 135, 180]) {
      const s = shield(front(200), AWAY).run(5);
      // The first member walks around the machine and takes the shield along.
      place(s.state, 0, GUARD.x, GUARD.y - 200);
      s.run(1);
      expect(s.state.guards[0]).toMatchObject({ mode: 'locked', target: 0, dirX: 0, dirY: -1 });
      const a = ((degrees - 90) * Math.PI) / 180;
      place(s.state, 1, GUARD.x + 200 * Math.cos(a), GUARD.y + 200 * Math.sin(a));
      expect(blocks(shootNow(s, 1)), `${degrees} degrees`).toBe(false);
    }
  });

  it.each([[0, true], [60, true], [74, true], [76, false], [120, false], [180, false]] as const)(
    'treats a clone that holds its angle %i degrees beside the front the same', (degrees, blocked) => {
      const [x, y] = front(200, degrees);
      const s = shield([x, y]);
      Object.assign(s.state.members[0]!, {
        stillTicks: SIM.memberSettleTicks, dirX: (GUARD.x - x) / 200, dirY: (GUARD.y - y) / 200,
      });
      s.run(1, () => [null]);
      expect(s.events('hold')).toHaveLength(1);
      expect(blocks(s)).toBe(blocked);
    });
});

describe('Sniper', () => {
  const POST = { x: 1500, y: 450 };
  const CONE = degreesOf(SIM.sniperConeCos);
  const sniper = (distance: number, degrees = 0, walls: Rect[] = []): Stepper => {
    const a = (degrees * Math.PI) / 180;
    const s = new Stepper(createState(makeMap({ guards: [guardAt(POST.x, POST.y, -1, 0, 'sniper')], walls }), 1));
    place(s.state, 0, POST.x - distance * Math.cos(a), POST.y + distance * Math.sin(a));
    return s;
  };
  const sees = (...args: Parameters<typeof sniper>): boolean => sniper(...args).run(1).events('lock').length === 1;

  it('sees 900 units far, but only 8 degrees to each side', () => {
    expect(CONE).toBeCloseTo(8, 9);
    expect([sees(900), sees(901)]).toEqual([true, false]);
    for (const distance of [100, 500, 890]) {
      expect([sees(distance, 7.9), sees(distance, -7.9)], `${distance}`).toEqual([true, true]);
      expect([sees(distance, 8.1), sees(distance, -8.1), sees(distance, 30)], `${distance}`).toEqual([false, false, false]);
    }
  });

  it('does not see through walls', () => {
    expect(sees(800, 0, [{ x: 1000, y: 440, w: 20, h: 20 }])).toBe(false);
  });

  it('aims for exactly 60 ticks', () => {
    const s = sniper(800).run(SIM.sniperAimTicks);
    expect(SIM.sniperAimTicks).toBe(60);
    expect(s.state.members[0]!.alive).toBe(true);
    s.run(1);
    expect(s.events('memberDied')).toMatchObject([{ tick: 61, by: 0 }]);
    expect(s.events('shot')).toMatchObject([{ by: 'guard', x1: POST.x, y1: POST.y, x2: POST.x - 800 }]);
  });

  it('follows its target out of the cone, up to its full range', () => {
    const s = sniper(500).run(5);
    place(s.state, 0, POST.x, POST.y - 440);
    s.run(1);
    expect(s.state.guards[0]).toMatchObject({ mode: 'locked', dirX: 0, dirY: -1 });
    place(s.state, 0, POST.x - 901, POST.y);
    s.run(1);
    expect(s.state.guards[0]).toMatchObject({ mode: 'linger', target: -1 });
  });
});

describe('Scout', () => {
  /** A Scout at GUARD that looks left, other guards, and one member somewhere. */
  const room = (others: GuardSpec[], member: Point = AWAY, walls: Rect[] = []): Stepper => {
    const s = new Stepper(createState(makeMap({ guards: [guardAt(GUARD.x, GUARD.y, -1, 0, 'scout'), ...others], walls }), 1));
    place(s.state, 0, ...member);
    return s;
  };
  const SEEN = front(VISION / 2);
  /** Looks away from everything that happens. */
  const sentry = (x: number, y: number): GuardSpec => guardAt(x, y, 1, 0);

  it('sees as far and as wide as a Sentry', () => {
    const sees = (distance: number, degrees = 0) => room([], front(distance, degrees)).run(1).events('alarm').length === 1;
    expect([sees(VISION), sees(VISION + 1)]).toEqual([true, false]);
    expect([sees(200, VISION_CONE - 1), sees(200, VISION_CONE + 1)]).toEqual([true, false]);
  });

  it('never shoots, however long it looks at somebody', () => {
    const s = room([], SEEN).run(SIM.roundTicks);
    expect(s.state.members[0]!.alive).toBe(true);
    expect(s.events('shot')).toEqual([]);
    expect(s.state.guards[0]).toMatchObject({ mode: 'locked', target: 0 });
  });

  it('raises one alarm at the moment it locks on, at the place of the member', () => {
    const s = room([], SEEN).run(100);
    expect(s.log.slice(0, 2)).toMatchObject([
      { tick: 1, type: 'lock', guard: 0 }, { tick: 1, type: 'alarm', guard: 0, x: SEEN[0], y: SEEN[1] },
    ]);
    expect(s.events('alarm')).toHaveLength(1);
    // Lost and found again: that is a new alarm.
    place(s.state, 0, ...AWAY);
    s.run(1);
    place(s.state, 0, ...SEEN);
    s.run(1);
    expect(s.events('alarm').map(({ tick }) => tick)).toEqual([1, 102]);
  });

  it('is heard up to 450 units away, also through walls', () => {
    const r = SIM.scoutAlarmRange;
    const wall = { x: GUARD.x - 300, y: GUARD.y - 200, w: 600, h: 20 };
    const s = room([sentry(GUARD.x + r, GUARD.y), sentry(GUARD.x + r + 1, GUARD.y), sentry(GUARD.x, GUARD.y - 300)], SEEN, [wall]).run(1);
    expect(s.state.guards.map((g) => g.mode)).toEqual(['locked', 'alert', 'watch', 'alert']);
  });

  it('makes a guard turn to the place at its usual speed, watch it for 90 ticks and return', () => {
    const s = room([sentry(GUARD.x + 100, GUARD.y)], SEEN);
    const g = s.state.guards[1]!;
    const turning = 180 / TURN;
    s.run(1);
    // Whoever was seen may walk away. The guard still looks at the old place.
    place(s.state, 0, ...AWAY);
    let before = angleOf(g);
    for (let i = 1; i < turning - 1; i++) {
      s.run(1);
      expect(Math.abs(angleOf(g) - before)).toBeCloseTo(TURN, 6);
      before = angleOf(g);
    }
    s.run(3);
    expect(g).toMatchObject({ mode: 'alert', dirX: -1 });

    const watched = [s.state.tick];
    while (g.mode === 'alert' && s.state.tick < 400) {
      s.run(1);
      expect(g.dirX).toBe(-1);
      watched.push(s.state.tick);
    }
    const arrived = Math.ceil(turning);
    expect(Math.abs(watched.at(-1)! - arrived - SIM.alarmWatchTicks)).toBeLessThanOrEqual(1);
    expect(g).toMatchObject({ mode: 'watch', timer: 0, alertX: 0, alertY: 0 });
    s.run(arrived + 1);
    expect(g).toMatchObject({ dirX: 1, dirY: 0 });
  });

  it('watches for exactly 90 ticks if it faces the place already', () => {
    const s = room([guardAt(GUARD.x, GUARD.y + 400, SEEN[0] - GUARD.x, -400)], SEEN);
    const modes = Array.from({ length: SIM.alarmWatchTicks }, () => s.run(1).state.guards[1]!.mode);
    expect(modes.indexOf('watch')).toBe(-1 + SIM.alarmWatchTicks);
  });

  it('does not disturb guards that have a target, and does not wake the dead', () => {
    const others = [guardAt(SEEN[0], SEEN[1] + 200, 0, -1), sentry(GUARD.x + 100, GUARD.y), guardAt(GUARD.x + 200, GUARD.y)];
    const s = room(others, [SEEN[0], SEEN[1] + 100]);
    s.state.guards[2]!.alive = false;
    s.run(1);
    expect(s.state.guards[1]!.mode).toBe('locked');
    place(s.state, 0, SEEN[0], SEEN[1] + 90);
    // The Scout loses it for a moment and finds it again, while the first guard keeps aiming.
    Object.assign(s.state.guards[0]!, { mode: 'watch', target: -1, timer: 0 });
    s.run(1);
    expect(s.events('alarm')).toHaveLength(2);
    expect(s.state.guards[1]).toMatchObject({ mode: 'locked', target: 0, timer: 1 });
    expect(s.state.guards[2]).toMatchObject({ alive: false, mode: 'watch' });
  });

  it('turns guards that linger, Shields, Snipers and other Scouts as well', () => {
    for (const kind of KINDS) {
      const s = room([guardAt(GUARD.x + 100, GUARD.y, 1, 0, kind)], SEEN);
      Object.assign(s.state.guards[1]!, { mode: 'linger', timer: 30 });
      s.run(1);
      expect(s.state.guards[1], kind).toMatchObject({ mode: 'alert', alertX: SEEN[0], alertY: SEEN[1] });
    }
  });

  it('lets an alerted guard lock on to whom it sees, with the full time to aim', () => {
    const s = room([sentry(GUARD.x + 30, GUARD.y)], SEEN).run(SIM.roundTicks);
    const [, lock] = s.events('lock');
    const [died] = s.events('memberDied');
    expect(lock).toMatchObject({ guard: 1, member: 0 });
    expect(lock!.tick).toBeGreaterThan((180 - VISION_CONE) / TURN - 2);
    expect(died).toMatchObject({ by: 1, tick: lock!.tick + SIM.guardAimTicks });
    expect(s.state.guards[1]).toMatchObject({ alertX: 0, alertY: 0 });
  });

  it('starts the watch again at the new place when there is another alarm', () => {
    // Close enough to hear the alarm, too far away to see anybody.
    const s = room([sentry(GUARD.x + 400, GUARD.y)], SEEN).run(1);
    place(s.state, 0, ...AWAY);
    s.run(100);
    const next = front(VISION * 0.4, 20);
    place(s.state, 0, ...next);
    const g = s.state.guards[1]!;
    const { timer } = g;
    s.run(1);
    expect(timer).toBeLessThan(SIM.alarmWatchTicks);
    expect(g).toMatchObject({ mode: 'alert', timer: SIM.alarmWatchTicks, alertX: next[0], alertY: next[1] });
  });

  it('interrupts a patrol, which goes on afterwards', () => {
    const y = GUARD.y + 200;
    const stop = (x: number) => ({ x, y, faceX: 0, faceY: 1, wait: 30 });
    const s = room([{ ...sentry(GUARD.x, y), patrol: [stop(GUARD.x), stop(GUARD.x + 300)] }]).run(60);
    const g = s.state.guards[1]!;
    const { x } = g;
    expect(x).toBeGreaterThan(GUARD.x);
    place(s.state, 0, ...SEEN);
    s.run(1);
    place(s.state, 0, ...AWAY);
    s.run(50);
    expect(g).toMatchObject({ mode: 'alert', x, y });
    s.run(SIM.roundTicks - 420);
    expect(g.mode).toBe('watch');
    expect(g.x).toBeGreaterThan(x);
  });

  it('copes with a member that stands exactly on another guard', () => {
    const s = room([sentry(...SEEN)], SEEN);
    s.run(SIM.alarmWatchTicks);
    const g = s.state.guards[1]!;
    expect([g.dirX, g.dirY].every(Number.isFinite)).toBe(true);
  });
});
