import type { RunState } from '../sim/run';
import { AudioEngine } from './AudioEngine';
import { cuesOf, tensionOf } from './cues';

/** The one loudspeaker of the page, shared by all scenes. */
export const audio = new AudioEngine();

/** Plays what the last simulation step sounds like. */
export function hearTick(run: RunState): void {
  for (const { cue, pitch } of cuesOf(run)) audio.play(cue, pitch);
  audio.setTension(tensionOf(run.sim));
}

/** Listens for the first click, and falls silent while the tab is hidden. */
export function connectAudio(): void {
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'touchend']) {
    window.addEventListener(type, () => audio.unlock(), { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? audio.sleep() : audio.wake()));
}
