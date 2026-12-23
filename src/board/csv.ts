import { SIM } from '../config';
import { compareRuns } from './ranking';
import type { Run } from './types';

const HEADER = 'nick,won,members,seconds,kills,captureTicks,mapId,simVersion,createdAt,source';

function escapeCsv(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Export runs in leaderboard order without including their ids or recordings. */
export function runsToCsv(runs: readonly Run[]): string {
  const rows = [...runs].sort(compareRuns).map((run) => [
    run.nick,
    String(run.won),
    String(run.members),
    run.won ? (run.timeTicks / SIM.tickRate).toFixed(2) : '',
    String(run.kills),
    String(run.captureTicks),
    run.mapId,
    String(run.simVersion),
    new Date(run.createdAt).toISOString(),
    run.source,
  ].map(escapeCsv).join(','));

  return `${[HEADER, ...rows].join('\r\n')}\r\n`;
}