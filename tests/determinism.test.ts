import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/maps';
import { hashState } from '../src/sim/hash';
import { createState } from '../src/sim/sim';
import type { SimState } from '../src/sim/types';
import { ALL_KINDS, ScriptedRun, digestRuns, guardAt, makeMap } from './helpers';

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

describe.each([...MAPS, ALL_KINDS].map((m) => [m.id, m] as const))('determinism on %s', (_, map) => {
  it('gives the same hash at every tick when a run is repeated', () => {
    for (const seed of SEEDS) {
      const first = new ScriptedRun(map, seed).finish();
      const second = new ScriptedRun(map, seed).finish();
      expect(second.hashes, `seed ${seed}`).toEqual(first.hashes);
    }
  });

  it('is not affected by another run stepped in between', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const a = new ScriptedRun(map, seed);
      const b = new ScriptedRun(map, seed + 100);
      for (let going = true; going; ) {
        const movedA = a.advance();
        const movedB = b.advance();
        going = movedA || movedB;
      }
      expect(a.hashes, `seed ${seed}`).toEqual(new ScriptedRun(map, seed).finish().hashes);
      expect(b.hashes, `seed ${seed + 100}`).toEqual(new ScriptedRun(map, seed + 100).finish().hashes);
    }
  });

  it('changes the hash from the tick on which one input differs', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const plain = new ScriptedRun(map, seed).finish();
      const edited = new ScriptedRun(map, seed, (input, round, tick) =>
        round === 1 && tick === 10 ? { ...input, y: input.y + 40 } : input).finish();
      expect(edited.hashes.slice(0, 10)).toEqual(plain.hashes.slice(0, 10));
      expect(edited.hashes[10], `seed ${seed}`).not.toBe(plain.hashes[10]);
    }
  });

  it('uses scripts that exercise the game: rounds, deaths, kills and holding clones', () => {
    const total = { nextRounds: 0, deaths: 0, kills: 0, holds: 0, captureTicks: 0 };
    for (const seed of SEEDS) {
      const { run, seen } = new ScriptedRun(map, seed).finish();
      total.nextRounds += run.round - 1;
      total.deaths += seen.deaths;
      total.kills += seen.kills;
      total.holds += seen.holds;
      total.captureTicks += run.sim.capture;
    }
    for (const [what, count] of Object.entries(total)) expect(count, what).toBeGreaterThan(0);
  });
});

describe('digests and hashing', () => {
  it('meets blocked shots and alarms in the room with every kind', () => {
    const total = { blocked: 0, alarm: 0, alert: 0, sniperShots: 0 };
    for (const seed of SEEDS) {
      const script = new ScriptedRun(ALL_KINDS, seed);
      while (script.advance()) {
        const { events, guards } = script.run.sim;
        total.alert += guards.filter((g) => g.mode === 'alert').length;
        for (const e of events) {
          if (e.type === 'blocked' || e.type === 'alarm') total[e.type] += 1;
          if (e.type === 'shot' && e.by === 'guard' && e.index === 3) total.sniperShots += 1;
        }
      }
    }
    for (const [what, count] of Object.entries(total)) expect(count, what).toBeGreaterThan(0);
  });

  it('covers the place that an alerted guard watches', () => {
    const state = createState(makeMap({ guards: [guardAt(800, 450)] }), 1);
    const g = state.guards[0]!;
    g.mode = 'alert';
    const hashes = [hashState(state)];
    g.alertX = 5;
    hashes.push(hashState(state));
    g.alertY = 5;
    hashes.push(hashState(state));
    expect(new Set(hashes).size).toBe(3);
  });

  // It plays every seeded run. A laptop on battery needs more than the usual 5 s for that.
  it('gives every seeded run its own digest', () => {
    const digests = digestRuns([...MAPS, ALL_KINDS]);
    expect(new Set(digests.map((d) => d.rolling)).size).toBe(digests.length);
  }, 30_000);

  const edits: Record<string, (s: SimState) => void> = {
    tick: (s) => { s.tick += 1; },
    capture: (s) => { s.capture += 1; },
    kills: (s) => { s.kills += 1; },
    outcome: (s) => { s.outcome = 'won'; },
    'member x': (s) => { s.members[1]!.x += 1e-9; },
    'member y': (s) => { s.members[1]!.y += 1e-9; },
    'member dirX': (s) => { s.members[0]!.dirX += 1e-9; },
    'member dirY': (s) => { s.members[0]!.dirY += 1e-9; },
    'member alive': (s) => { s.members[0]!.alive = false; },
    'member stillTicks': (s) => { s.members[0]!.stillTicks += 1; },
    'member cooldown': (s) => { s.members[0]!.cooldown += 1; },
    'member holding': (s) => { s.members[0]!.holding = true; },
    'guard x': (s) => { s.guards[0]!.x += 1e-9; },
    'guard y': (s) => { s.guards[0]!.y += 1e-9; },
    'guard dirX': (s) => { s.guards[0]!.dirX += 1e-9; },
    'guard dirY': (s) => { s.guards[0]!.dirY += 1e-9; },
    'guard alive': (s) => { s.guards[0]!.alive = false; },
    'guard mode': (s) => { s.guards[0]!.mode = 'linger'; },
    'guard target': (s) => { s.guards[0]!.target = 1; },
    'guard timer': (s) => { s.guards[0]!.timer += 1; },
    'guard patrolIndex': (s) => { s.guards[0]!.patrolIndex += 1; },
    'guard patrolWait': (s) => { s.guards[0]!.patrolWait += 1; },
  };

  it.each(Object.entries(edits))('the hash covers %s', (_, edit) => {
    const map = makeMap({ guards: [guardAt(800, 450)] });
    const state = createState(map, 2);
    const before = hashState(state);
    expect(hashState(createState(map, 2))).toBe(before);
    edit(state);
    expect(hashState(state)).not.toBe(before);
  });
});
