import { SIM } from '../config';
import { decodeRun } from '../board/record';
import type { Run } from '../board/types';
import { getMap } from '../maps';
import type { MapData } from '../maps/types';
import { openLastRound, stepRecorded } from '../replay/resimulate';
import { isLiveAlive } from '../sim/run';

/** Five names for five kinds of win. The recording of the run decides, not anything the game noted down. */
export type TitleId = 'lone-wolf' | 'perfect-team' | 'mastermind' | 'pacifist' | 'ghost';

export interface Title {
  id: TitleId;
  name: string;
  /** What has to happen, for the level grid. */
  need: string;
}

export const TITLES: readonly Title[] = [
  { id: 'lone-wolf', name: 'Lone Wolf', need: 'Win with one member' },
  { id: 'perfect-team', name: 'Perfect Team', need: 'Win with five members, all alive' },
  { id: 'mastermind', name: 'Mastermind', need: 'Win after your own death' },
  { id: 'pacifist', name: 'Pacifist', need: 'Win a round without a shot' },
  { id: 'ghost', name: 'Ghost', need: 'Win a round unnoticed' },
];

/**
 * Titles that nobody has ever earned on a level, not even the planner of scripts/title-runs.ts. They may
 * be impossible there, so the game does not ask for them.
 */
const NEVER_SEEN: Record<string, readonly TitleId[]> = {
  crossfire: ['ghost'],
  alarm: ['pacifist'],
  'full-house': ['ghost'],
  'two-places': ['pacifist'],
};

/** The titles that a map offers. For each of them tests/title-runs.json has a run. */
export function titlesFor(map: MapData): Title[] {
  // One member cannot stand in two places.
  return TITLES.filter(({ id }) => (id !== 'lone-wolf' || map.sites.length === 1) && !NEVER_SEEN[map.id]?.includes(id));
}

/** What happened in the winning round. */
interface Win {
  members: number;
  alive: number;
  liveAlive: boolean;
  /** Shots of members. */
  shots: number;
  /** How often an enemy noticed a member. */
  noticed: number;
}

/** Plays the last round of a won run again and watches. */
function watchWin(run: Run): Win {
  const state = openLastRound(getMap(run.mapId), decodeRun(run));
  const round = decodeRun(run).at(-1)!;
  let shots = 0;
  let noticed = 0;
  while (state.sim.outcome === 'running') {
    stepRecorded(state, round);
    for (const event of state.sim.events) {
      if (event.type === 'shot' && event.by === 'member') shots += 1;
      if (event.type === 'lock') noticed += 1;
    }
  }
  const alive = state.sim.members.filter((m) => m.alive).length;
  return { members: state.round, alive, liveAlive: isLiveAlive(state), shots, noticed };
}

const EARNED: Record<TitleId, (win: Win) => boolean> = {
  'lone-wolf': ({ members }) => members === 1,
  'perfect-team': ({ members, alive }) => members === SIM.maxMembers && alive === members,
  mastermind: ({ liveAlive }) => !liveAlive,
  pacifist: ({ shots }) => shots === 0,
  ghost: ({ noticed }) => noticed === 0,
};

/** Every title that this run would earn on a map that offers them all. The run has to be a verified one. */
export function deservedBy(run: Run): TitleId[] {
  if (!run.won) return [];
  const win = watchWin(run);
  return TITLES.map(({ id }) => id).filter((id) => EARNED[id](win));
}

/** The titles that this run has earned, in the order of the list. */
export function titlesOf(run: Run): TitleId[] {
  const offered = titlesFor(getMap(run.mapId)).map(({ id }) => id);
  return deservedBy(run).filter((id) => offered.includes(id));
}
