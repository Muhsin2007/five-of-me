import Phaser from 'phaser';
import type { Run } from '../board/types';
import { describeWin } from '../goals/names';
import { getMap } from '../maps';
import { Menu } from '../render/Menu';
import { LEFT, RIGHT, TEXT } from '../render/palette';
import { line, openScreen } from '../render/screen';
import { drawMapPreview } from '../render/World';
import { takeInvitation } from '../share/invitation';
import { ClickLock } from './ClickLock';
import { leaveTo, playScene, startRun } from './navigation';

const MAP_WIDTH = 860;

/** The first screen when the page was opened with the link of a friend. */
export class InviteScene extends Phaser.Scene {
  constructor() {
    super('invite');
  }

  create(): void {
    openScreen(this);
    void takeInvitation()?.then((run) => {
      if (this.scene.isActive()) this.show(run);
    });
  }

  private show(run: Run | null): void {
    const { isOpen: ready } = new ClickLock(this);
    const menu = new Menu(this);
    const leave = { text: 'Main menu', onClick: () => leaveTo(this, 'menu') };
    if (run) {
      const title = line(this, 130, describeWin(run), TEXT, 60).setName('result');
      // Smaller, not shorter: the result stands at the end.
      if (title.width > RIGHT - LEFT) title.setFontSize(Math.floor((60 * (RIGHT - LEFT)) / title.width));
      const map = getMap(run.mapId);
      const scale = MAP_WIDTH / map.width;
      drawMapPreview(this.add.graphics().setPosition(RIGHT - MAP_WIDTH, 250).setScale(scale), map);
      menu.list(this, [{ text: 'Accept', onClick: () => this.accept(run) }, leave], { y: 283, ready });
    } else {
      line(this, 130, 'This link is damaged or belongs to another version of the game.', TEXT, 46).setName('result');
      menu.list(this, [leave], { y: 283, ready });
    }
    menu.selectFirst();
  }

  /** The level may still be locked in the Challenge. Nothing there changes. */
  private accept(run: Run): void {
    playScene(this).select(run.mapId, 'friend', { friend: run });
    startRun(this, run.mapId, 'friend');
  }
}
