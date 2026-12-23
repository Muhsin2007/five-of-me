import { afterEach, describe, expect, it } from 'vitest';
import { Board } from '../src/board/Board';
import { VerificationError, recordRun, verifyRun } from '../src/board/record';
import { FLOW, SIM, isTuned } from '../src/config';
import { MAPS } from '../src/maps';
import { createRun, restartRound } from '../src/sim/run';
import { ScriptedRun } from './helpers';

const MAP = MAPS[0]!;
const ABOUT = { createdAt: 1, source: 'player' } as const;

/** Changes numbers the way the tuning panel does. */
const change = (values: object): void => { Object.assign(SIM, values); };
const { guardAimTicks } = SIM;
const { transitionMs } = FLOW;
afterEach(() => {
  Object.assign(SIM, { guardAimTicks });
  Object.assign(FLOW, { transitionMs });
});

/** A run in which guardAimTicks is changed for the ticks from `from` to `to`. */
function tunedRun(from: number, to: number): ScriptedRun {
  const scripted = new ScriptedRun(MAP, 2);
  for (let tick = 0; ; tick++) {
    if (tick === from) change({ guardAimTicks: guardAimTicks + 1 });
    if (tick === to) change({ guardAimTicks });
    if (!scripted.advance()) return scripted;
  }
}

describe('runs with changed numbers', () => {
  it('are noticed for every group of numbers', () => {
    expect(isTuned()).toBe(false);
    change({ guardAimTicks: 5 });
    expect(isTuned()).toBe(true);
    change({ guardAimTicks });
    Object.assign(FLOW, { transitionMs: 1 });
    expect(isTuned()).toBe(true);
    Object.assign(FLOW, { transitionMs });
    expect(isTuned()).toBe(false);
  });

  it('are never recorded, even if the numbers were changed for one tick only', () => {
    // The first tick, one in the middle, and the whole run.
    for (const [from, to] of [[0, 1], [30, 31], [0, Infinity]] as const) {
      const { run } = tunedRun(from, to);
      change({ guardAimTicks });
      expect(run.finished).toBe(true);
      expect(() => recordRun(run, ABOUT), `${from} to ${to}`).toThrow(VerificationError);
    }
  });

  it('do not spoil the next run', () => {
    tunedRun(0, 1);
    const { run } = new ScriptedRun(MAP, 2).finish();
    expect(run.practice).toBe(false);
    expect(() => verifyRun(recordRun(run, ABOUT))).not.toThrow();
  });

  it('nothing gets onto the board while numbers are changed', () => {
    const record = recordRun(new ScriptedRun(MAP, 2).finish().run, { ...ABOUT, nick: 'ACE' });
    const board = new Board(() => new Promise(() => {}), []);
    change({ guardAimTicks: guardAimTicks + 1 });
    expect(() => board.add(record)).toThrow(VerificationError);
    expect(board.runs(MAP.id)).toEqual([]);
    change({ guardAimTicks });
    board.add(record);
    expect(board.runs(MAP.id)).toHaveLength(1);
  });
});

it('a run with a repeated round is never recorded', () => {
  const scripted = new ScriptedRun(MAP, 2);
  for (let i = 0; i < 20; i++) scripted.advance();
  restartRound(scripted.run);
  expect(scripted.run).toMatchObject({ round: 1, current: [], practice: true, sim: { tick: 0, outcome: 'running' } });
  scripted.finish();
  expect(() => recordRun(scripted.run, ABOUT)).toThrow(VerificationError);
  expect(createRun(MAP).practice).toBe(false);
});
