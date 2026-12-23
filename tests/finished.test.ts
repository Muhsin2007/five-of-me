import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { AudioEngine } from '../src/audio/AudioEngine';
import { SOUNDS, type Cue } from '../src/audio/sounds';
import { loadDefaultMap, saveDefaultMap } from '../src/booth/defaultMap';
import { Board } from '../src/board/Board';
import { DEFAULT_NICK } from '../src/board/nick';
import { SIM } from '../src/config';
import { MAPS } from '../src/maps';
import { FinishedRun } from '../src/scenes/FinishedRun';
import { createRun, nextRound, restartRound, stepRun, type RunState } from '../src/sim/run';
import { ScriptedRun } from './helpers';

const MAP = MAPS[0]!;
const played = (): RunState => new ScriptedRun(MAP, 2).finish().run;
const emptyBoard = (): Board => new Board(async () => { throw new Error('No storage today'); }, []);

let warn: MockInstance<typeof console.warn>;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => {
  warn.mockRestore();
  vi.unstubAllGlobals();
});

describe('a finished run', () => {
  it('is saved once, with the first nick, however often a screen asks for it', () => {
    const board = emptyBoard();
    const finished = new FinishedRun(played(), board, 7);
    expect(board.runs(MAP.id)).toEqual([]);
    const saved = finished.save('FAN');
    expect(saved).toMatchObject({ nick: 'FAN', createdAt: 7, source: 'player' });
    expect(finished.save()).toBe(saved);
    expect(board.runs(MAP.id)).toEqual([saved]);
  });

  it('counts under the default nick when the player leaves without one', () => {
    const board = emptyBoard();
    new FinishedRun(played(), board).save();
    expect(board.runs(MAP.id).map((run) => run.nick)).toEqual([DEFAULT_NICK]);
  });

  it('is never saved after practice, or when it does not pass verification', () => {
    const board = emptyBoard();
    const scripted = new ScriptedRun(MAP, 2);
    for (let i = 0; i < 30; i++) scripted.advance();
    restartRound(scripted.run);
    const practice = new FinishedRun(scripted.finish().run, board);
    expect(practice.practice).toBe(true);

    // A lost run that claims more than was played.
    const forged = createRun(MAP);
    while (!forged.finished) {
      stepRun(forged, { x: 700, y: 550, fire: false });
      if (!forged.finished && forged.sim.outcome === 'lost') nextRound(forged);
    }
    expect(new FinishedRun(forged, board).record).not.toBeNull();
    forged.bestKills = MAP.guards.length;
    for (const finished of [practice, new FinishedRun(forged, board)]) {
      expect(finished.record).toBeNull();
      expect(finished.save('FAN')).toBeNull();
    }
    expect(board.runs(MAP.id)).toEqual([]);
  });

  it('is not saved while numbers are changed', () => {
    const board = emptyBoard();
    const finished = new FinishedRun(played(), board);
    const { guardAimTicks } = SIM;
    try {
      Object.assign(SIM, { guardAimTicks: guardAimTicks + 1 });
      expect(finished.save('FAN')).toBeNull();
    } finally {
      Object.assign(SIM, { guardAimTicks });
    }
    expect(finished.save('FAN')).not.toBeNull();
  });
});

describe('the map for new visitors', () => {
  it('is kept, and falls back to the first map', () => {
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => { items.set(key, value); },
    });
    expect(loadDefaultMap()).toBe(MAP.id);
    expect(saveDefaultMap(MAPS[1]!.id)).toBe(true);
    expect(loadDefaultMap()).toBe(MAPS[1]!.id);
    for (const key of items.keys()) items.set(key, 'a map that is gone');
    expect(loadDefaultMap()).toBe(MAP.id);
  });

  it('works without storage', () => {
    const blocked = (): never => { throw new Error('Blocked'); };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(loadDefaultMap()).toBe(MAP.id);
    expect(saveDefaultMap(MAPS[1]!.id)).toBe(false);
  });
});

describe('sound before the first click and without Web Audio', () => {
  it('does nothing and never throws', () => {
    let opened = 0;
    const engine = new AudioEngine(() => { opened++; throw new Error('No sound here'); });
    const use = (): void => {
      for (const cue of Object.keys(SOUNDS)) engine.play(cue as Cue);
      engine.setLevels({ music: 1, effects: 1, muted: false });
      engine.setMusic(3);
      engine.setTension(1);
      engine.silenceGame();
      engine.update();
      engine.sleep();
      engine.wake();
    };
    use();
    expect(opened).toBe(0);
    engine.unlock();
    engine.unlock();
    use();
    expect([opened, warn.mock.calls.length, engine.state, engine.playing]).toEqual([1, 1, 'locked', 0]);
  });
});
