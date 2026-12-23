import type Phaser from 'phaser';
import manifest from '../../art/manifest.json';
import type { GuardKind } from '../maps/types';

/** Only what is listed here gets into the build: neither the 3D models nor the preview picture. */
const PICTURES = import.meta.glob<string>(['../../art/*.{png,webp}', '!../../art/preview-gameplay.png'], {
  eager: true, query: '?url', import: 'default',
});

/** Key of the texture with the shadow of a unit. */
export const shadowOf = (key: string): string => `${key}-shadow`;

/** `member-1.png` becomes the texture `member-1`. */
const keyOf = (file: string): string => file.replace(/^.*\//, '').replace(/\.\w+$/, '');

const MEMBERS = manifest.members.files.map(keyOf);
const PORTRAITS = manifest.portraits.members.map(keyOf);

const { sentry, shield, sniper, scout } = manifest.enemies;

/** The picture of every kind and the end of its barrel. Without one, the unit never shoots. */
export const GUARD_ART: Readonly<Record<GuardKind, { readonly key: string; readonly muzzle: Point | null; readonly hovers: boolean }>> = {
  sentry: { key: keyOf(sentry.file), muzzle: point(sentry.muzzle), hovers: true },
  shield: { key: keyOf(shield.file), muzzle: point(shield.muzzle), hovers: false },
  sniper: { key: keyOf(sniper.file), muzzle: point(sniper.muzzle), hovers: false },
  scout: { key: keyOf(scout.file), muzzle: null, hovers: true },
};
export const MEMBER_MUZZLE = point(manifest.members.muzzle);

/** Pictures of units have twice the resolution of the map. */
export const UNIT_SCALE = manifest.members.mapSize[0]! / manifest.members.size[0]!;
export const FLOOR = { keys: manifest.floor.files.map(keyOf), step: manifest.floor.mapSize[0]! } as const;
export const WALL = { key: keyOf(manifest.wall.file), cornerPx: manifest.wall.nineSliceCornerPx, corner: manifest.wall.cornerMapUnits } as const;
export const SITE = { key: keyOf(manifest.site.file), circlePx: manifest.site.circleRadiusPx } as const;
export const TITLE = { background: keyOf(manifest.title.background), logo: keyOf(manifest.title.logo) } as const;

export function memberKey(index: number): string {
  return MEMBERS[index % MEMBERS.length]!;
}

export function portraitKey(index: number): string {
  return PORTRAITS[index % PORTRAITS.length]!;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

function point([x, y]: number[]): Point {
  return { x: x!, y: y! };
}

/** The face of an enemy, for its introduction. */
export function guardPortrait(kind: GuardKind): string {
  return keyOf(manifest.portraits.enemies[kind]);
}

/** Where the barrel of a unit ends. */
export function muzzleAt(muzzle: Point, x: number, y: number, dirX: number, dirY: number): Point {
  return { x: x + muzzle.x * dirX - muzzle.y * dirY, y: y + muzzle.x * dirY + muzzle.y * dirX };
}

/** Asks the loader for every picture that is not there yet. */
export function loadArt(scene: Phaser.Scene): void {
  for (const [file, url] of Object.entries(PICTURES)) {
    if (!scene.textures.exists(keyOf(file))) scene.load.image(keyOf(file), url);
  }
}

/** Shadows are made once from the pictures. A quarter of the size is enough for something blurred. */
export function makeShadows(textures: Phaser.Textures.TextureManager): void {
  for (const key of [...MEMBERS, ...Object.values(GUARD_ART).map((art) => art.key)]) {
    const [w, h] = [manifest.members.size[0]! / 4, manifest.members.size[1]! / 4];
    const texture = textures.createCanvas(shadowOf(key), w, h);
    if (!texture) continue;
    const { context } = texture;
    // The picture itself stays outside. Only its shadow falls onto the canvas.
    context.shadowColor = '#000';
    context.shadowBlur = 3;
    context.shadowOffsetX = w * 2;
    context.drawImage(imageOf(textures, key), -w * 2, 0, w, h);
    texture.refresh();
  }
}

export function imageOf(textures: Phaser.Textures.TextureManager, key: string): CanvasImageSource {
  return textures.get(key).getSourceImage() as CanvasImageSource;
}
