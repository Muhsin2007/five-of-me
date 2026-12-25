import Phaser from 'phaser';
import { DEFAULT_NICK } from '../board/nick';
import type { Run } from '../board/types';
import { loadLastNick } from '../booth/lastNick';
import { SHARE } from '../config';
import { describeWin } from '../goals/names';
import { TITLES } from '../goals/titles';
import { Menu } from '../render/Menu';
import { RIGHT, TEXT } from '../render/palette';
import { heading, line, openScreen } from '../render/screen';
import { copyText } from '../share/clipboard';
import { saveFile } from '../share/file';
import { packLink } from '../share/link';
import { drawPicture } from '../share/picture';
import { ClickLock } from './ClickLock';
import { open, type FinishedData, type NickData } from './navigation';

const PICTURE = { key: 'victory picture', width: 860, y: 520 } as const;

/** Opened from the results of a win: a link for a friend, and a picture. Never at a booth. */
export class ShareScene extends Phaser.Scene {
  private link: string | null = null;
  private message!: Phaser.GameObjects.Text;

  constructor() {
    super('share');
  }

  create({ finished }: FinishedData): void {
    this.link = null;
    openScreen(this);
    const { record, titles, newTitle, nick } = finished;
    // Only a win leads here.
    const run: Run = { ...record!, nick: nick ?? (loadLastNick() || DEFAULT_NICK) };
    heading(this, 'Challenge a friend');
    // What the friend will read.
    line(this, 205, describeWin(run)).setName('result');
    this.message = line(this, 760, '', TEXT, 28).setName('message');

    const title = TITLES.find(({ id }) => id === (newTitle ?? titles[0]));
    const picture = drawPicture(run, title?.name ?? null);
    this.showPicture(picture);

    const { isOpen: ready } = new ClickLock(this);
    const menu = new Menu(this);
    const [copy] = menu.list(this, [
      { text: 'Copy link', disabled: true, onClick: () => void this.copy() },
      { text: 'Save picture', onClick: () => this.save(picture) },
      ...(nick === null ? [{
        text: run.nick === DEFAULT_NICK ? 'Add my name' : 'Change my name',
        name: 'Name',
        onClick: () => open(this, { key: 'nick', data: { finished, back: 'share' } satisfies NickData }),
      }] : []),
      { text: 'Back', onClick: () => open(this, { key: 'results', data: { finished } satisfies FinishedData }) },
    ], { y: 340, ready });
    menu.selectFirst();

    // Ready before the click: some browsers allow copying only during one.
    void packLink(run, location.origin + location.pathname).then((link) => {
      if (!this.scene.isActive()) return;
      if (link.length > SHARE.linkChars) {
        this.message.setText('This run is too long for a link.\nThe picture still works.');
        return;
      }
      this.link = link;
      copy!.setDisabled(false);
      menu.select(copy);
    });
  }

  private async copy(): Promise<void> {
    const copied = this.link !== null && await copyText(this.link);
    if (this.scene.isActive()) this.message.setText(copied ? 'Link copied' : 'The browser does not allow copying');
  }

  private save(picture: HTMLCanvasElement): void {
    picture.toBlob((blob) => {
      if (blob) saveFile(blob, 'five-of-me.png');
      if (this.scene.isActive()) this.message.setText(blob ? 'Picture saved' : 'The picture could not be saved');
    }, 'image/png');
  }

  /** Exactly what will be saved, only smaller. */
  private showPicture(picture: HTMLCanvasElement): void {
    this.textures.addCanvas(PICTURE.key, picture);
    const { width, height } = SHARE.picture;
    this.add.image(RIGHT, PICTURE.y, PICTURE.key).setOrigin(1, 0.5)
      .setDisplaySize(PICTURE.width, (PICTURE.width * height) / width);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.textures.remove(PICTURE.key));
  }
}
