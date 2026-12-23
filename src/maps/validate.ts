import { HUD, SIM } from '../config';
import { length, lineOfSight } from '../sim/geometry';
import { KINDS, kindOf } from '../sim/kinds';
import { createState, step } from '../sim/sim';
import type { GuardSpec, MapData, Rect, Site } from './types';

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Distance between the points that the search for a way to the site tries. */
const GRID = 10;
const GUARDS = { min: 3, max: 6 } as const;

/** Everything that is wrong with a map, in words. An empty list means that the map is fine. */
export function validateMap(map: MapData): string[] {
  const sites = checkSites(map);
  // Nothing else can be said about a map without a site.
  if (map.sites.length === 0) return sites;
  return [
    ...sites,
    ...checkPlaces(map),
    ...checkGuards(map),
    ...checkPatrols(map),
    ...checkSpawnIsHidden(map),
    ...map.sites.flatMap((site, i) => checkSiteIsReachable(map, site, nameOfSite(map, i))),
    ...checkScreen(map),
  ];
}

function checkPlaces(map: MapData): string[] {
  const problems: string[] = [];

  const check = (what: string, at: Point, radius: number): void => {
    if (!isInside(map, at, radius)) problems.push(`${what} is not inside the map`);
    if (map.walls.some((wall) => distanceToRect(at, wall) < radius)) problems.push(`${what} overlaps a wall`);
  };
  check('The spawn', map.spawn, SIM.memberRadius);
  map.sites.forEach((site, i) => {
    const name = nameOfSite(map, i);
    if (!isInside(map, site, site.r)) problems.push(`The circle of ${name} is not completely inside the map`);
    check(`The centre of ${name}`, site, SIM.memberRadius);
  });
  map.guards.forEach((guard, i) => {
    check(`Guard ${i + 1}`, guard, SIM.guardRadius);
    guard.patrol?.forEach((stop, k) => check(`Patrol stop ${k + 1} of guard ${i + 1}`, stop, SIM.guardRadius));
  });
  return problems;
}

function checkGuards(map: MapData): string[] {
  const problems: string[] = [];
  const { min, max } = GUARDS;
  if (map.guards.length < min || map.guards.length > max) {
    problems.push(`The number of guards is ${map.guards.length}, not ${min} to ${max}`);
  }
  map.guards.forEach((guard, i) => {
    if (!KINDS.includes(kindOf(guard))) problems.push(`Guard ${i + 1} is of the unknown kind ${guard.kind}`);
    if (isZero(guard)) problems.push(`Guard ${i + 1} has no facing direction`);
    guard.patrol?.forEach((stop, k) => {
      if (isZero(stop)) problems.push(`Patrol stop ${k + 1} of guard ${i + 1} has no facing direction`);
    });
  });
  return problems;
}

/** A guard walks from its post to the first stop, and then round and round. */
function checkPatrols(map: MapData): string[] {
  return map.guards.flatMap((guard, i) => {
    const blocked = guard.patrol && walks(guard).some(([a, b]) => map.walls.some((wall) => distanceToPath(a, b, wall) < SIM.guardRadius));
    return blocked ? [`The patrol of guard ${i + 1} crosses a wall`] : [];
  });
}

/** Every straight line that a guard walks. A guard without a patrol stands on its post. */
function walks(guard: GuardSpec): [Point, Point][] {
  const stops = guard.patrol ?? [];
  const legs = stops.map((stop, k): [Point, Point] => [stop, stops[(k + 1) % stops.length]!]);
  return [[guard, stops[0] ?? guard], ...legs];
}

/** Asks the simulation itself: after one tick no guard may be aiming at a member on the spawn. */
function checkSpawnIsHidden(map: MapData): string[] {
  const { guards } = step(createState(map, 1), [{ ...map.spawn, fire: false }]);
  return guards.flatMap((guard, i) =>
    guard.mode === 'locked' ? [`Guard ${i + 1} sees the spawn at the start of a round`] : []);
}

/** With two sites nobody may reach both of them from one place. */
function checkSites({ sites }: MapData): string[] {
  const [a, b] = sites;
  if (sites.length < 1 || sites.length > 2) return [`The number of sites is ${sites.length}, not 1 or 2`];
  return a && b && distance(a, b) <= a.r + b.r ? ['The two sites overlap'] : [];
}

function nameOfSite({ sites }: MapData, index: number): string {
  return sites.length > 1 ? `site ${index + 1}` : 'the site';
}

/** Searches from the spawn over a grid of points where a member fits. */
function checkSiteIsReachable(map: MapData, site: Site, name: string): string[] {
  const seen = new Set<string>();
  const queue: Point[] = [map.spawn];
  for (let at = queue.pop(); at; at = queue.pop()) {
    const key = `${at.x},${at.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isInside(map, at, SIM.memberRadius)) continue;
    const here = at;
    if (map.walls.some((wall) => distanceToRect(here, wall) < SIM.memberRadius)) continue;
    if (distance(at, site) <= site.r) return [];
    queue.push(
      { x: at.x + GRID, y: at.y }, { x: at.x - GRID, y: at.y },
      { x: at.x, y: at.y + GRID }, { x: at.x, y: at.y - GRID },
    );
  }
  return [`A member cannot walk from the spawn to ${name}`];
}

function checkScreen(map: MapData): string[] {
  return Object.entries(HUD).flatMap(([name, area]) => [
    ...(map.walls.some((wall) => overlaps(wall, area)) ? [`A wall is hidden under the ${name}`] : []),
    ...map.guards.flatMap((guard, i) =>
      walks(guard).some(([a, b]) => distanceToPath(a, b, area) < SIM.guardRadius)
        ? [`Guard ${i + 1} is hidden under the ${name}`] : []),
  ]);
}

function isZero(guard: { readonly faceX: number; readonly faceY: number }): boolean {
  return guard.faceX === 0 && guard.faceY === 0;
}

function isInside(map: MapData, at: Point, radius: number): boolean {
  return at.x >= radius && at.y >= radius && at.x <= map.width - radius && at.y <= map.height - radius;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function distance(a: Point, b: Point): number {
  return length(a.x - b.x, a.y - b.y);
}

function distanceToRect(at: Point, r: Rect): number {
  return distance(at, {
    x: Math.max(r.x, Math.min(at.x, r.x + r.w)),
    y: Math.max(r.y, Math.min(at.y, r.y + r.h)),
  });
}

/** Distance between a straight path and a wall, 0 if they touch. */
function distanceToPath(a: Point, b: Point, r: Rect): number {
  if (!lineOfSight(a.x, a.y, b.x, b.y, [r])) return 0;
  const corners = [
    { x: r.x, y: r.y }, { x: r.x + r.w, y: r.y },
    { x: r.x, y: r.y + r.h }, { x: r.x + r.w, y: r.y + r.h },
  ];
  return Math.min(distanceToRect(a, r), distanceToRect(b, r), ...corners.map((c) => distanceToSegment(c, a, b)));
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const squared = dx * dx + dy * dy;
  const along = squared === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / squared;
  const t = Math.max(0, Math.min(1, along));
  return distance(p, { x: a.x + dx * t, y: a.y + dy * t });
}
