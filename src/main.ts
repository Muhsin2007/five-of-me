import Phaser from 'phaser';
import { Board } from './board/Board';
import { BoardScene } from './scenes/BoardScene';
import { PlayScene } from './scenes/PlayScene';
import { ReplayScene } from './scenes/ReplayScene';
import { ResultsScene } from './scenes/ResultsScene';
import type { RunState } from './sim/run';

declare global {
  interface Window {
    /** Dev builds only: lets browser tests look at the running game. */
    __fiveOfMe?: {
      readonly run: RunState;
      readonly board: Board;
      /** The run that is being replayed, or null. */
      readonly replay: RunState | null;
      /** Keys of the scenes on screen, from bottom to top. */
      readonly scenes: string[];
      /** Visible buttons by name, with their centre in map units. */
      readonly buttons: Record<string, { x: number; y: number }>;
      /** Visible texts of the topmost scene. */
      readonly texts: string[];
      /** Number of objects in the play scene. It must not grow. */
      readonly objects: number;
    };
  }
}

const board = new Board();
const play = new PlayScene();
const replay = new ReplayScene();

const game = new Phaser.Game({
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
  // Later scenes are drawn on top. Only the first one starts by itself.
  scene: [play, new ResultsScene(board), new BoardScene(board), replay],
});

if (import.meta.env.DEV) {
  // Imported only here, so that the panel is not part of the production build.
  void import('./dev/TuningPanel').then(({ TuningPanel }) => new TuningPanel(() => play.restartRound()));

  const active = (): Phaser.Scene[] => game.scene.getScenes(true);
  const visible = (scene: Phaser.Scene | undefined): Phaser.GameObjects.GameObject[] =>
    (scene?.children.list ?? []).filter((o) => (o as Phaser.GameObjects.Rectangle).visible);
  window.__fiveOfMe = {
    get run() {
      return play.run;
    },
    board,
    get replay() {
      return replay.sys.isActive() ? replay.run : null;
    },
    get scenes() {
      return active().map((scene) => scene.sys.settings.key);
    },
    get buttons() {
      const boxes = visible(active().at(-1)).filter((o) => o.name.startsWith('button:'));
      return Object.fromEntries(boxes.map((o) => {
        const { x, y } = o as Phaser.GameObjects.Rectangle;
        return [o.name.slice('button:'.length), { x, y }];
      }));
    },
    get texts() {
      return visible(active().at(-1))
        .filter((o): o is Phaser.GameObjects.Text => o.type === 'Text')
        .map((o) => o.text)
        .filter((text) => text !== '');
    },
    get objects() {
      return play.children.list.length;
    },
  };
}
