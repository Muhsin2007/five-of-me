import type { Rect } from '../maps/types';

/** Only + - * / and Math.sqrt are allowed here: they are exact in every browser. */

export function length(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

/**
 * Distance along the ray (unit direction) at which it enters the rectangle,
 * or Infinity. A ray that starts inside returns 0.
 */
export function rayRect(ox: number, oy: number, dx: number, dy: number, r: Rect): number {
  let near = 0;
  let far = Infinity;

  if (dx === 0) {
    if (ox < r.x || ox > r.x + r.w) return Infinity;
  } else {
    const a = (r.x - ox) / dx;
    const b = (r.x + r.w - ox) / dx;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }

  if (dy === 0) {
    if (oy < r.y || oy > r.y + r.h) return Infinity;
  } else {
    const a = (r.y - oy) / dy;
    const b = (r.y + r.h - oy) / dy;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }

  return near <= far ? near : Infinity;
}

/** Distance along the ray at which it enters the circle, or Infinity. */
export function rayCircle(
  ox: number, oy: number, dx: number, dy: number,
  cx: number, cy: number, radius: number,
): number {
  const lx = cx - ox;
  const ly = cy - oy;
  const inside = lx * lx + ly * ly <= radius * radius;
  if (inside) return 0;
  const along = lx * dx + ly * dy;
  if (along < 0) return Infinity;
  const offSquared = lx * lx + ly * ly - along * along;
  const half = radius * radius - offSquared;
  return half < 0 ? Infinity : along - Math.sqrt(half);
}

/** Distance to the nearest wall along the ray, at most `max`. */
export function rayWalls(
  ox: number, oy: number, dx: number, dy: number, walls: readonly Rect[], max: number,
): number {
  let best = max;
  for (const wall of walls) best = Math.min(best, rayRect(ox, oy, dx, dy, wall));
  return best;
}

/** True if no wall crosses the segment between the two points. */
export function lineOfSight(
  ax: number, ay: number, bx: number, by: number, walls: readonly Rect[],
): boolean {
  const dist = length(bx - ax, by - ay);
  if (dist === 0) return true;
  return rayWalls(ax, ay, (bx - ax) / dist, (by - ay) / dist, walls, dist) >= dist;
}

/** Push a circle out of all walls and keep it inside the map. */
export function resolveCircle(
  x: number, y: number, radius: number, walls: readonly Rect[], width: number, height: number,
): { x: number; y: number } {
  for (const r of walls) {
    const nx = Math.max(r.x, Math.min(x, r.x + r.w));
    const ny = Math.max(r.y, Math.min(y, r.y + r.h));
    const dx = x - nx;
    const dy = y - ny;
    const d2 = dx * dx + dy * dy;
    if (d2 >= radius * radius) continue;
    if (d2 > 0) {
      const d = Math.sqrt(d2);
      x = nx + (dx / d) * radius;
      y = ny + (dy / d) * radius;
      continue;
    }
    // The centre is inside the wall: leave through the closest side.
    const left = x - r.x;
    const right = r.x + r.w - x;
    const top = y - r.y;
    const bottom = r.y + r.h - y;
    const least = Math.min(left, right, top, bottom);
    if (least === left) x = r.x - radius;
    else if (least === right) x = r.x + r.w + radius;
    else if (least === top) y = r.y - radius;
    else y = r.y + r.h + radius;
  }
  return {
    x: Math.max(radius, Math.min(x, width - radius)),
    y: Math.max(radius, Math.min(y, height - radius)),
  };
}
