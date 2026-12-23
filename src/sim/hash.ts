import type { SimState } from './types';

const MODE = { watch: 0, locked: 1, linger: 2, alert: 3 } as const;
const OUTCOME = { running: 0, won: 1, lost: 2 } as const;

/** FNV-1a over the exact bits of every number that defines the state. */
export function hashState(state: SimState): string {
  const view = new DataView(new ArrayBuffer(8));
  let hash = 0x811c9dc5;

  const add = (value: number): void => {
    // Adding 0 turns -0 into 0, which the simulation treats as equal.
    view.setFloat64(0, value + 0, true);
    for (let i = 0; i < 8; i++) {
      hash = Math.imul(hash ^ view.getUint8(i), 0x01000193);
    }
  };

  add(state.tick);
  add(state.capture);
  add(state.capturing ? 1 : 0);
  add(state.kills);
  add(OUTCOME[state.outcome]);
  for (const m of state.members) {
    add(m.x);
    add(m.y);
    add(m.dirX);
    add(m.dirY);
    add(m.alive ? 1 : 0);
    add(m.stillTicks);
    add(m.cooldown);
    add(m.holding ? 1 : 0);
  }
  for (const g of state.guards) {
    add(g.x);
    add(g.y);
    add(g.dirX);
    add(g.dirY);
    add(g.alive ? 1 : 0);
    add(MODE[g.mode]);
    add(g.target);
    add(g.timer);
    add(g.patrolIndex);
    add(g.patrolWait);
    // Both are 0 otherwise. Hashes of maps without a Scout stay what they were.
    if (g.mode === 'alert') {
      add(g.alertX);
      add(g.alertY);
    }
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
