import { SIM } from '../config';
import { length, lineOfSight, rayCircle, rayWalls, resolveCircle } from './geometry';
import { kindAt } from './kinds';
import type { Guard, Input, Member, SimState } from './types';

/** Apply one tick of input to a living member. null means its recording is over. */
export function stepMember(state: SimState, index: number, input: Input | null): void {
  const m = state.members[index]!;
  if (!m.alive) return;
  if (m.cooldown > 0) m.cooldown -= 1;

  if (input === null) {
    holdAngle(state, index);
    return;
  }

  const dx = input.x - m.x;
  const dy = input.y - m.y;
  const dist = length(dx, dy);
  if (dist > 0) {
    m.dirX = dx / dist;
    m.dirY = dy / dist;
  }

  if (input.fire) {
    m.stillTicks += 1;
    if (canShoot(m)) shoot(state, index, m.dirX, m.dirY);
    return;
  }
  walk(state, m, dist);
}

function walk(state: SimState, m: Member, dist: number): void {
  if (dist <= SIM.memberStopDistance) {
    m.stillTicks += 1;
    return;
  }
  const { walls, width, height } = state.map;
  const pace = Math.min(SIM.memberSpeed, dist);
  const next = resolveCircle(
    m.x + m.dirX * pace, m.y + m.dirY * pace, SIM.memberRadius, walls, width, height,
  );
  if (next.x === m.x && next.y === m.y) {
    m.stillTicks += 1;
    return;
  }
  m.x = next.x;
  m.y = next.y;
  m.stillTicks = 0;
}

function canShoot(m: Member): boolean {
  return m.stillTicks >= SIM.memberSettleTicks && m.cooldown === 0;
}

/** A clone that outlived its recording keeps its last facing and guards that angle. */
function holdAngle(state: SimState, index: number): void {
  const m = state.members[index]!;
  if (!m.holding) {
    m.holding = true;
    state.events.push({ type: 'hold', member: index });
  }
  m.stillTicks += 1;
  if (!canShoot(m)) return;

  let best = Infinity;
  let aimX = 0;
  let aimY = 0;
  for (const g of state.guards) {
    if (!g.alive) continue;
    const dx = g.x - m.x;
    const dy = g.y - m.y;
    const dist = length(dx, dy);
    if (dist === 0 || dist > SIM.memberShotRange || dist >= best) continue;
    if (dx * m.dirX + dy * m.dirY < SIM.holdConeCos * dist) continue;
    if (!lineOfSight(m.x, m.y, g.x, g.y, state.map.walls)) continue;
    best = dist;
    aimX = dx / dist;
    aimY = dy / dist;
  }
  if (best < Infinity) shoot(state, index, aimX, aimY);
}

function shoot(state: SimState, index: number, dx: number, dy: number): void {
  const m = state.members[index]!;
  m.cooldown = SIM.memberFireIntervalTicks;

  let reach = rayWalls(m.x, m.y, dx, dy, state.map.walls, SIM.memberShotRange);
  let victim = -1;
  for (let i = 0; i < state.guards.length; i++) {
    const g = state.guards[i]!;
    if (!g.alive) continue;
    const at = rayCircle(m.x, m.y, dx, dy, g.x, g.y, SIM.guardRadius);
    if (at < reach) {
      reach = at;
      victim = i;
    }
  }

  const x = m.x + dx * reach;
  const y = m.y + dy * reach;
  const blocked = victim >= 0 && kindAt(state.map, victim) === 'shield' && isInFront(state.guards[victim]!, m);
  state.events.push({ type: 'shot', by: 'member', index, hit: victim >= 0 && !blocked, x1: m.x, y1: m.y, x2: x, y2: y });
  if (blocked) {
    state.events.push({ type: 'blocked', guard: victim, by: index, x, y });
  } else if (victim >= 0) {
    state.guards[victim]!.alive = false;
    state.kills += 1;
    state.events.push({ type: 'guardDied', guard: victim, by: index });
  }
}

/**
 * Whether the Shield covers a shot from this member. Where the member stands
 * decides, not the exact line of the shot: somebody who touches the machine
 * could otherwise fire past the edge of the shield.
 */
function isInFront(g: Guard, m: Member): boolean {
  const dx = m.x - g.x;
  const dy = m.y - g.y;
  return dx * g.dirX + dy * g.dirY >= SIM.shieldFrontCos * length(dx, dy);
}
