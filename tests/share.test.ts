import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadDemoRuns } from '../src/board/demos';
import { recordRun, verifyRun } from '../src/board/record';
import type { Run } from '../src/board/types';
import { SHARE, SIM } from '../src/config';
import { describeWin } from '../src/goals/names';
import { MAPS, getMap } from '../src/maps';
import { checksum } from '../src/replay/encoding';
import { LinkError } from '../src/share/bytes';
import { isRunLink, packLink, unpackLink } from '../src/share/link';
import { routesOf } from '../src/share/routes';
import { createRun, nextRound, stepRun } from '../src/sim/run';

const wins = loadDemoRuns().filter((run) => run.won);
const shieldWall = { ...wins.find((run) => run.mapId === 'shield-wall')!, nick: 'KAI' };

/** The bytes inside a link that is not compressed. */
const unzipped = async (run: Run): Promise<Uint8Array> => {
  vi.stubGlobal('CompressionStream', undefined);
  const link = await packLink(run);
  vi.unstubAllGlobals();
  expect(link.startsWith('#run=0')).toBe(true);
  return Uint8Array.from(Buffer.from(link.slice(6), 'base64url'));
};
/** A link around any bytes, as somebody who knows the format would write it. */
const forge = (body: Uint8Array): string => {
  const sum = Buffer.alloc(4);
  sum.writeUInt32LE(checksum(body));
  return `#run=0${Buffer.concat([body, sum]).toString('base64url')}`;
};
const bodyOf = async (run: Run): Promise<Uint8Array> => (await unzipped(run)).slice(0, -4);

afterEach(() => { vi.unstubAllGlobals(); });

describe('a link with a run', () => {
  it.each(MAPS.map(({ id }) => id))('brings the run back: %s', async (id) => {
    const run = wins.find(({ mapId }) => mapId === id)!;
    const link = await packLink(run);
    expect(link).toMatch(/^#run=1[A-Za-z0-9_-]+$/);
    const { nick, members, timeTicks, kills, captureTicks, mapId, rounds } = run;
    expect(await unpackLink(link)).toMatchObject({ nick, members, timeTicks, kills, captureTicks, mapId, rounds, won: true });
  });

  it('works without compression as well', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const link = await packLink(shieldWall);
    vi.unstubAllGlobals();
    expect(link.startsWith('#run=0')).toBe(true);
    expect((await unpackLink(link)).rounds).toEqual(shieldWall.rounds);
  });

  it('follows the address of the page', async () => {
    const link = await packLink(shieldWall, 'https://example.test/game/');
    expect(link.startsWith('https://example.test/game/#run=')).toBe(true);
  });

  it('is told apart from other anchors', () => {
    expect(isRunLink('#run=1abc')).toBe(true);
    expect(isRunLink('#about')).toBe(false);
    expect(isRunLink('')).toBe(false);
  });

  it('says who won what', () => {
    expect(describeWin({ ...shieldWall, members: 3, timeTicks: 505 })).toBe('KAI won Shield Wall with 3 of me in 8.42 s');
    expect(describeWin({ ...shieldWall, nick: 'YOU' })).toMatch(/^Your friend won Shield Wall/);
    expect(describeWin({ ...shieldWall, nick: 'A'.repeat(500) }).length).toBeLessThan(80);
  });
});

describe('a link that cannot be trusted', () => {
  it('is refused when any part of it is cut off', async () => {
    const link = await packLink(shieldWall);
    for (let length = 0; length < link.length; length += 23) {
      await expect(unpackLink(link.slice(0, length)), `${length} characters`).rejects.toThrow();
    }
  });

  it('is refused when any byte of it is changed', async () => {
    const bytes = await unzipped(shieldWall);
    for (let at = 0; at < bytes.length; at++) {
      const damaged = bytes.slice();
      damaged[at]! ^= 1 << (at % 8);
      await expect(unpackLink(`#run=0${Buffer.from(damaged).toString('base64url')}`), `byte ${at}`).rejects.toThrow();
    }
  });

  it('is refused when a character of the compressed form is changed', async () => {
    const link = await packLink(shieldWall);
    for (let at = 6; at < link.length; at += 7) {
      const other = link[at] === 'A' ? 'B' : 'A';
      // The last character may hold bits that mean nothing. The run is then the same one.
      const result = await unpackLink(link.slice(0, at) + other + link.slice(at + 1)).catch(() => null);
      if (result) expect(result.rounds).toEqual(shieldWall.rounds);
    }
  });

  it.each(['#run=', '#run=1', '#run=2AAAA', '#run=0<b>', '#run=0A', '#run=1AAAA', '#run=0AAAAAAAAAAAA', 'run=0AAAA'])(
    'is refused when it is nonsense: %s', async (text) => { await expect(unpackLink(text)).rejects.toThrow(); });

  it('is refused with extra data at the end', async () => {
    const body = await bodyOf(shieldWall);
    await expect(unpackLink(forge(body))).resolves.toBeTruthy();
    await expect(unpackLink(forge(Uint8Array.from([...body, 0])))).rejects.toThrow('extra data');
  });

  it('is refused from another version of the format or of the simulation', async () => {
    const body = await bodyOf(shieldWall);
    await expect(unpackLink(forge(body.with(0, 2)))).rejects.toThrow('Unknown link format 2');
    expect(body[1]).toBe(SIM.version);
    await expect(unpackLink(forge(body.with(1, SIM.version + 1)))).rejects.toThrow('simulation version');
  });

  it('is refused for a level that does not exist', async () => {
    for (const mapId of ['', 'nowhere', '__proto__']) {
      await expect(unpackLink(forge(await bodyOf({ ...shieldWall, mapId })))).rejects.toThrow('unknown level');
    }
  });

  it('is not even read when it is too long', async () => {
    const decode = vi.fn();
    vi.stubGlobal('atob', decode);
    await expect(unpackLink(`#run=0${'A'.repeat(SHARE.readChars)}`)).rejects.toThrow('too long');
    expect(decode).not.toHaveBeenCalled();
  });

  it('is refused as soon as it unpacks to too much', async () => {
    const bomb = new Response(new Blob([new Uint8Array(5_000_000)]).stream().pipeThrough(new CompressionStream('deflate-raw')));
    const link = `#run=1${Buffer.from(await bomb.arrayBuffer()).toString('base64url')}`;
    expect(link.length).toBeLessThan(SHARE.readChars);
    await expect(unpackLink(link)).rejects.toThrow('holds too much');
  });

  it('is refused when it promises more data than it has', async () => {
    const huge = Uint8Array.from([1, SIM.version, 0xff, 0xff, 0xff, 0xff, 0x0f]);
    await expect(unpackLink(forge(huge))).rejects.toThrow(LinkError);
    await expect(unpackLink(forge(Uint8Array.from([1, SIM.version, ...Array<number>(9).fill(0xff)])))).rejects.toThrow('too large');
  });

  it('is refused with a wrong number of rounds', async () => {
    for (const rounds of [[], Array.from({ length: 6 }, () => shieldWall.rounds[0]!)]) {
      await expect(unpackLink(forge(await bodyOf({ ...shieldWall, rounds })))).rejects.toThrow('number of rounds');
    }
  });

  it('is refused with a name that nobody can type', async () => {
    for (const nick of ['', 'kai', 'K I', '<IMG>', 'КАЙ', 'KAI\n']) {
      await expect(unpackLink(forge(await bodyOf({ ...shieldWall, nick }))), nick).rejects.toThrow('name');
    }
  });

  it('loses a name that the filter blocks, but keeps the run', async () => {
    const run = await unpackLink(await packLink({ ...shieldWall, nick: 'SH1T' }));
    expect(run.nick).toBe('YOU');
    expect(run.rounds).toEqual(shieldWall.rounds);
  });
});

describe('a link that claims more than the run did', () => {
  it.each([
    ['a better time', { timeTicks: shieldWall.timeTicks - 1 }],
    ['more kills', { kills: shieldWall.kills + 1 }],
    ['a longer capture', { captureTicks: shieldWall.captureTicks + 1 }],
  ])('%s', async (_what, lie) => {
    await expect(unpackLink(await packLink({ ...shieldWall, ...lie }))).rejects.toThrow('claims');
  });

  it('fewer members', async () => {
    const run = wins.find(({ members }) => members > 1)!;
    await expect(unpackLink(await packLink({ ...run, members: 1, rounds: run.rounds.slice(0, 1) }))).rejects.toThrow();
  });

  it('a win that was a loss', async () => {
    const state = createRun(getMap('first-steps'));
    const { x, y } = state.map.spawn;
    // Nobody moves until the time is over, five times.
    for (;;) {
      while (state.sim.outcome === 'running') stepRun(state, { x, y, fire: false });
      if (state.finished) break;
      nextRound(state);
    }
    const lost = recordRun(state, { createdAt: 0, source: 'player' });
    expect(lost.won).toBe(false);
    await expect(unpackLink(await packLink(lost))).rejects.toThrow('claims won true');
  });

  it('the rounds of another level', async () => {
    await expect(unpackLink(await packLink({ ...shieldWall, mapId: 'crossfire' }))).rejects.toThrow();
  });
});

it('the routes on the picture begin at the start and belong to everybody who took part', () => {
  for (const run of wins) {
    const { spawn } = getMap(run.mapId);
    const routes = routesOf(verifyRun(run));
    expect(routes).toHaveLength(run.members);
    for (const { points } of routes) expect(points[0]).toEqual({ x: spawn.x, y: spawn.y });
    expect(routes.some(({ alive }) => alive)).toBe(true);
  }
});
