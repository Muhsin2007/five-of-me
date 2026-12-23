import { SIM } from '../config';
import { length, lineOfSight } from './geometry';
import { aimTicks, coneCos, kindAt, visionRange } from './kinds';
import type { Guard, SimState } from './types';
import type { GuardKind } from '../maps/types';

export function stepGuard(state: SimState, index: number): void {
  const g = state.guards[index]!;
  if (!g.alive) return;
  const kind = kindAt(state.map, index);

  if (g.mode === 'locked') {
    stepLocked(state, index, kind);
    return;
  }

  const target = chooseTarget(state, g, kind);
  if (target >= 0) {
    g.mode = 'locked';
    g.target = target;
    g.timer = 0;
    forgetAlarm(g);
    faceMember(state, g, target);
    state.events.push({ type: 'lock', guard: index, member: target });
    if (kind === 'scout') raiseAlarm(state, index, target);
    return;
  }

  if (g.mode === 'linger') {
    g.timer -= 1;
    if (g.timer <= 0) {
      g.mode = 'watch';
      g.timer = 0;
    }
    return;
  }
  if (g.mode === 'alert') {
    watchAlarm(g);
    return;
  }
  watch(state, index);
}

/** A locked guard ignores everyone except its target. */
function stepLocked(state: SimState, index: number, kind: GuardKind): void {
  const g = state.guards[index]!;
  const m = state.members[g.target]!;
  if (!m.alive || !inReach(state, g, g.target, kind)) {
    linger(g);
    return;
  }
  faceMember(state, g, g.target);
  g.timer += 1;
  if (g.timer < aimTicks(kind)) return;

  m.alive = false;
  state.events.push({
    type: 'shot', by: 'guard', index, hit: true, x1: g.x, y1: g.y, x2: m.x, y2: m.y,
  });
  state.events.push({ type: 'memberDied', member: g.target, by: index });
  linger(g);
}

function linger(g: Guard): void {
  g.mode = 'linger';
  g.target = -1;
  g.timer = SIM.guardLingerTicks;
}

/** Every guard close enough that has no target turns to the place where the member is now. Walls do not matter. */
function raiseAlarm(state: SimState, scout: number, member: number): void {
  const { x: fromX, y: fromY } = state.guards[scout]!;
  const { x, y } = state.members[member]!;
  state.events.push({ type: 'alarm', guard: scout, x, y });
  for (const g of state.guards) {
    if (!g.alive || g.mode === 'locked') continue;
    const dx = g.x - fromX;
    const dy = g.y - fromY;
    if (dx * dx + dy * dy > SIM.scoutAlarmRange * SIM.scoutAlarmRange) continue;
    g.mode = 'alert';
    g.timer = SIM.alarmWatchTicks;
    g.alertX = x;
    g.alertY = y;
  }
}

/** Turn to the place of the alarm, watch it for a while, then go back to work. */
function watchAlarm(g: Guard): void {
  const dx = g.alertX - g.x;
  const dy = g.alertY - g.y;
  // Somebody was seen exactly where this guard stands: any direction will do.
  if ((dx !== 0 || dy !== 0) && !turnTowards(g, dx, dy)) return;
  g.timer -= 1;
  if (g.timer > 0) return;
  g.mode = 'watch';
  g.timer = 0;
  forgetAlarm(g);
}

function forgetAlarm(g: Guard): void {
  g.alertX = 0;
  g.alertY = 0;
}

/** Nearest visible living member; the lowest index wins a tie. */
function chooseTarget(state: SimState, g: Guard, kind: GuardKind): number {
  let best = Infinity;
  let target = -1;
  for (let i = 0; i < state.members.length; i++) {
    const m = state.members[i]!;
    if (!m.alive) continue;
    const dx = m.x - g.x;
    const dy = m.y - g.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= best) continue;
    if (dx * g.dirX + dy * g.dirY < coneCos(kind) * Math.sqrt(d2)) continue;
    if (!inReach(state, g, i, kind)) continue;
    best = d2;
    target = i;
  }
  return target;
}

function inReach(state: SimState, g: Guard, member: number, kind: GuardKind): boolean {
  const m = state.members[member]!;
  const dx = m.x - g.x;
  const dy = m.y - g.y;
  const range = visionRange(kind);
  if (dx * dx + dy * dy > range * range) return false;
  return lineOfSight(g.x, g.y, m.x, m.y, state.map.walls);
}

function faceMember(state: SimState, g: Guard, member: number): void {
  const m = state.members[member]!;
  const dx = m.x - g.x;
  const dy = m.y - g.y;
  const dist = length(dx, dy);
  if (dist === 0) return;
  g.dirX = dx / dist;
  g.dirY = dy / dist;
}

/** Walk the patrol if there is one, otherwise turn back to the post facing. */
function watch(state: SimState, index: number): void {
  const g = state.guards[index]!;
  const spec = state.map.guards[index]!;
  const stop = spec.patrol?.[g.patrolIndex];
  if (!spec.patrol || !stop) {
    turnTowards(g, spec.faceX, spec.faceY);
    return;
  }

  const dx = stop.x - g.x;
  const dy = stop.y - g.y;
  const dist = length(dx, dy);
  if (dist > 0) {
    turnTowards(g, dx, dy);
    if (dist <= SIM.guardPatrolSpeed) {
      g.x = stop.x;
      g.y = stop.y;
    } else {
      g.x += (dx / dist) * SIM.guardPatrolSpeed;
      g.y += (dy / dist) * SIM.guardPatrolSpeed;
    }
    return;
  }

  turnTowards(g, stop.faceX, stop.faceY);
  g.patrolWait += 1;
  if (g.patrolWait >= stop.wait) {
    g.patrolWait = 0;
    g.patrolIndex = (g.patrolIndex + 1) % spec.patrol.length;
  }
}

/** Rotate at a fixed speed using precomputed sine and cosine, without trigonometry. True once it faces there. */
function turnTowards(g: Guard, wantX: number, wantY: number): boolean {
  const wantLength = length(wantX, wantY);
  const wx = wantX / wantLength;
  const wy = wantY / wantLength;
  if (g.dirX * wx + g.dirY * wy >= SIM.guardTurnCos) {
    g.dirX = wx;
    g.dirY = wy;
    return true;
  }
  const side = g.dirX * wy - g.dirY * wx >= 0 ? 1 : -1;
  const s = SIM.guardTurnSin * side;
  const nx = g.dirX * SIM.guardTurnCos - g.dirY * s;
  const ny = g.dirX * s + g.dirY * SIM.guardTurnCos;
  const n = length(nx, ny);
  g.dirX = nx / n;
  g.dirY = ny / n;
  return false;
}
