/** One finished run, as it is stored. The schema comes from section 4 of the brief. */
export interface Run {
  id: string;
  /** One or more characters, A-Z or 0-9. */
  nick: string;
  won: boolean;
  /** Team size in the final round, 1 to 5. */
  members: number;
  /** Length of the winning round, or SIM.roundTicks if the run was lost. */
  timeTicks: number;
  /** Best round. */
  kills: number;
  /** Best round. */
  captureTicks: number;
  mapId: string;
  simVersion: number;
  /** Epoch ms, for display, the "today" filter and the last tie-break. */
  createdAt: number;
  source: 'player' | 'demo';
  /** The date of the level of the day, "2026-12-25", if the run was started as that. */
  day?: string | undefined;
  /** Encoded inputs per round, see src/replay/encoding.ts. */
  rounds: Uint8Array[];
}

/** The part of a run that the simulation decides. */
export type Result = Pick<Run, 'won' | 'members' | 'timeTicks' | 'kills' | 'captureTicks'>;
