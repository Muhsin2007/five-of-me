import type { MapData, Site } from '../maps/types';
import { SIM } from '../config';
import { length } from './geometry';
import { stepGuard } from './guards';
import { stepMember } from './members';
import type { Input, SimState } from './types';

/** The state every round starts from. It depends only on the map and the team size. */
export function createState(map: MapData, members: number): SimState {
  const toSiteX = map.sites[0]!.x - map.spawn.x;
  const toSiteY = map.sites[0]!.y - map.spawn.y;
  const toSite = length(toSiteX, toSiteY);
  return {
    map,
    tick: 0,
    members: Array.from({ length: members }, () => ({
      x: map.spawn.x,
      y: map.spawn.y,
      dirX: toSite > 0 ? toSiteX / toSite : 1,
      dirY: toSite > 0 ? toSiteY / toSite : 0,
      alive: true,
      stillTicks: 0,
      cooldown: 0,
      holding: false,
    })),
    guards: map.guards.map((spec) => {
      const n = length(spec.faceX, spec.faceY);
      return {
        x: spec.x,
        y: spec.y,
        dirX: spec.faceX / n,
        dirY: spec.faceY / n,
        alive: true,
        mode: 'watch' as const,
        target: -1,
        timer: 0,
        alertX: 0,
        alertY: 0,
        patrolIndex: 0,
        patrolWait: 0,
      };
    }),
    capture: 0,
    capturing: false,
    kills: 0,
    outcome: 'running',
    events: [],
  };
}

/**
 * Advance the world by one tick. Mutates and returns the state.
 * Order: members, guards, capture, outcome. It is part of the rules: a member
 * who shoots on the same tick as a guard wins the duel.
 */
export function step(state: SimState, inputs: readonly (Input | null)[]): SimState {
  if (state.outcome !== 'running') return state;
  state.events = [];
  state.tick += 1;

  for (let i = 0; i < state.members.length; i++) stepMember(state, i, inputs[i] ?? null);
  for (let i = 0; i < state.guards.length; i++) stepGuard(state, i);

  state.capturing = state.map.sites.every((site) => isHeld(state, site));
  if (state.capturing) state.capture += 1;

  if (state.capture >= SIM.captureTicks) state.outcome = 'won';
  else if (state.tick >= SIM.roundTicks || state.members.every((m) => !m.alive)) {
    state.outcome = 'lost';
  }
  return state;
}

/** True while a living member stands in the circle. */
export function isHeld(state: SimState, { x, y, r }: Site): boolean {
  return state.members.some((m) => {
    const dx = m.x - x;
    const dy = m.y - y;
    return m.alive && dx * dx + dy * dy <= r * r;
  });
}
