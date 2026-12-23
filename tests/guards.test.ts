import { describe, expect, it } from 'vitest';
import type { Rect } from '../src/maps/types';
import { SIM } from '../src/config';
import { createState } from '../src/sim/sim';
import { Stepper, go, guardAt, makeMap, place } from './helpers';
import {
  AWAY, BEHIND, DEATH_TICK, GUARD, TURN, VISION, VISION_CONE, duel, front,
} from './rooms';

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
