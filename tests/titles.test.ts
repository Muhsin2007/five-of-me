import { describe, expect, it } from 'vitest';
import { unpackRun, type PackedRun } from '../src/board/demos';
import { recordRun, verifyRun } from '../src/board/record';
import type { Run } from '../src/board/types';
import { SIM } from '../src/config';
import { TITLES, titlesFor, titlesOf } from '../src/goals/titles';
import { MAPS, getMap } from '../src/maps';
import { ScriptedRun } from './helpers';
import titleRuns from './title-runs.json';

/** Found by the bots, one per level and title. `npm run titles` looks for them. */
const PROOFS = (titleRuns as PackedRun[]).map(unpackRun);
const proofsOn = (mapId: string): string[] =>
  PROOFS.filter((run) => run.mapId === mapId).map(({ id }) => id.replace(`title-${mapId}-`, ''));

describe('titles', () => {
  it.each(PROOFS.map((run): [string, Run] => [run.id, run]))('%s is earned by its recording', (id, run) => {
    expect(verifyRun(run)).toEqual(run);
    expect(titlesOf(run).map((title) => `title-${run.mapId}-${title}`)).toContain(id);
  });

  it.each(MAPS.map(({ id }) => id))('%s asks only for titles that somebody has earned there', (mapId) => {
    expect(titlesFor(getMap(mapId)).map(({ id }) => id)).toEqual(proofsOn(mapId));
  });

  it('there is no Lone Wolf where two places have to be held', () => {
    expect(titlesFor(getMap('two-places')).map(({ name }) => name)).not.toContain('Lone Wolf');
  });

  it('need what they say', () => {
    for (const run of PROOFS) {
      const titles = titlesOf(run);
      expect(titles.includes('lone-wolf')).toBe(run.members === 1 && run.mapId !== 'two-places');
      if (run.members !== SIM.maxMembers) expect(titles).not.toContain('perfect-team');
      // The live player of a perfect team is alive.
      if (titles.includes('mastermind')) expect(titles).not.toContain('perfect-team');
      // Nobody dies of anything but a shot. Kills are the best of all rounds, so this holds for one round only.
      if (run.members === 1 && run.kills > 0) expect(titles).not.toContain('pacifist');
    }
  });

  it('are never given for a lost run', () => {
    const lost = Array.from({ length: 12 }, (_, i) => new ScriptedRun(getMap('three-lanes'), i + 1).finish().run)
      .map((run) => recordRun(run, { createdAt: 1, source: 'player' })).filter((run) => !run.won);
    expect(lost.length).toBeGreaterThan(0);
    for (const run of lost) expect(titlesOf(run)).toEqual([]);
  });

  it('have different names', () => {
    expect(new Set(TITLES.map(({ name }) => name)).size).toBe(TITLES.length);
  });
});
