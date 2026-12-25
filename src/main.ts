import Phaser from 'phaser';
import { audio, connectAudio } from './audio';
import { loadDefaultMap } from './booth/defaultMap';
import { Board } from './board/Board';
import { checkForUpdates } from './pwa';
import { AdminScene } from './scenes/AdminScene';
import { BoardScene } from './scenes/BoardScene';
import { EndingScene } from './scenes/EndingScene';
import { IdleScene } from './scenes/IdleScene';
import { IntroScene } from './scenes/IntroScene';
import { InviteScene } from './scenes/InviteScene';
import { LoadingScene } from './scenes/LoadingScene';
import { LossScene } from './scenes/LossScene';
import { LevelsScene } from './scenes/LevelsScene';
import { MeetScene } from './scenes/MeetScene';
import type { Mode } from './scenes/navigation';
import { MenuScene } from './scenes/MenuScene';
import { PauseScene } from './scenes/PauseScene';
import { PlayScene } from './scenes/PlayScene';
import { ReplayScene } from './scenes/ReplayScene';
import { ResultsScene } from './scenes/ResultsScene';
import { NickScene } from './scenes/NickScene';
import { AttractScene } from './scenes/AttractScene';
import { SettingsScene } from './scenes/SettingsScene';
import { ShareScene } from './scenes/ShareScene';
import type { Phase } from './scenes/RunFlow';
import { progress } from './progress';
import type { Progress } from './progress/progress';
import { loadFonts } from './render/fonts';
import { MAX_TEXTURES } from './render/warmUp';
import { COLOR } from './render/palette';
import { settings } from './settings';
import { receiveInvitation } from './share/invitation';
import type { RunState } from './sim/run';

declare global {
  interface Window {
    /** Dev builds only: lets browser tests look at the running game. */
    __fiveOfMe?: {
      readonly run: RunState;
      /** What the run is doing: see RunFlow. */
      readonly phase: Phase;
      readonly mode: Mode;
      readonly progress: Progress;
      readonly board: Board;
      /** The run that is being replayed, or null. */
      readonly replay: RunState | null;
      /** Keys of the scenes on screen, from bottom to top, without the one that watches for visitors leaving. */
      readonly scenes: string[];
      /** Visible buttons by name, with their centre in map units. */
      readonly buttons: Record<string, { x: number; y: number }>;
      /** Visible texts of the topmost scene. */
      readonly texts: string[];
      /** Number of objects in all scenes. It must not grow. */
      readonly objects: number;
      /** Time runs this many times faster. The simulated ticks stay the same. */
      speed: number;
      /** Plays instead of the mouse. */
      autopilot: PlayScene['autopilot'];
      /** Sounds since the page has loaded, oldest first. */
      readonly heard: readonly string[];
      readonly audio: typeof audio;
      readonly settings: typeof settings;
      /** Seconds until the game returns to the main menu, while they are shown. */
      readonly countdown: number | null;
      /** The picture of the topmost screen shakes. */
      readonly shaking: boolean;
      /** Counts as an input. */
      touch(): void;
    };
  }
}

// Together with the pictures. The loading screen waits for both.
void loadFonts();
receiveInvitation();

const board = new Board();
const play = new PlayScene(board, loadDefaultMap());
const replay = new ReplayScene();
const idle = new IdleScene();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1600,
  height: 900,
  backgroundColor: COLOR.background,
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
  // The portraits are often shown much smaller than they are.
  render: { mipmapFilter: 'LINEAR_MIPMAP_LINEAR', maxTextures: MAX_TEXTURES },
  // Later scenes are drawn on top. Only the first one starts by itself.
  scene: [
    new LoadingScene(), play, new IntroScene(), new InviteScene(), new MenuScene(board), new AttractScene(board), new LevelsScene(board), new MeetScene(), new LossScene(board), new ResultsScene(board), new ShareScene(), new NickScene(),
    new BoardScene(board), new EndingScene(), replay, new PauseScene(), new SettingsScene(), new AdminScene(board), idle,
  ],
});

connectAudio();
game.events.on(Phaser.Core.Events.STEP, () => audio.update());
checkForUpdates();

if (import.meta.env.DEV) {
  // Imported only here, so that the panel is not part of the production build.
  void import('./dev/TuningPanel').then(({ TuningPanel }) => new TuningPanel(() => play.restartRound()));

  const active = (): Phaser.Scene[] => game.scene.getScenes(true).filter((scene) => scene !== idle);
  const visible = (scene: Phaser.Scene | undefined): Phaser.GameObjects.GameObject[] =>
    (scene?.children.list ?? []).filter((o) => (o as Phaser.GameObjects.Rectangle).visible);
  const heard: string[] = [];
  audio.onPlay = (cue) => {
    heard.push(cue);
    if (heard.length > 500) heard.shift();
  };
  window.__fiveOfMe = {
    get run() {
      return play.run;
    },
    get phase() {
      return play.flow.phase;
    },
    get mode() {
      return play.mode;
    },
    get progress() {
      return progress.current;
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
      return game.scene.scenes.reduce((sum, scene) => sum + scene.children.list.length, 0);
    },
    get speed() {
      return play.flow.speed;
    },
    set speed(value) {
      play.flow.speed = value;
    },
    get autopilot() {
      return play.autopilot;
    },
    set autopilot(value) {
      play.autopilot = value;
    },
    heard,
    audio,
    settings,
    get countdown() {
      return idle.countdown;
    },
    get shaking() {
      return active().at(-1)?.cameras.main.shakeEffect.isRunning ?? false;
    },
    touch: () => idle.touch(),
  };
}
