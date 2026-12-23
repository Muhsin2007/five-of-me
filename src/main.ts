import Phaser from 'phaser';
import { PlayScene } from './scenes/PlayScene';
import type { RunState } from './sim/run';

declare global {
  interface Window {
    /** Dev builds only: lets browser tests look at the running game. */
    __fiveOfMe?: { readonly run: RunState };
  }
}

const scene = new PlayScene();

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1600,
  height: 900,
  backgroundColor: '#000000',
  banner: false,
  disableContextMenu: true,
  audio: { noAudio: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: {
    // Listening on the full-window parent keeps aim alive over the letterbox bars.
    mouse: { target: 'game' },
    // Two fingers: the first moves, the second shoots.
    activePointers: 2,
  },
  scene,
});

if (import.meta.env.DEV) {
  window.__fiveOfMe = {
    get run() {
      return scene.run;
    },
  };
}
