import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import { HUD } from '../src/config';
import { PointerInput } from '../src/scenes/PointerInput';
import { makeMap } from './helpers';

type Handler = (pointer: FakePointer) => void;

class FakePointer {
  x = 0;
  y = 0;
  button = 0;
  isDown = false;
  downTime = 0;
  constructor(readonly wasTouch: boolean) {}
  leftButtonDown(): boolean {
    return this.isDown && this.button === 0;
  }
}

/** Stands in for the parts of Phaser's input plugin that PointerInput uses. */
class FakePlugin {
  readonly mousePointer = new FakePointer(false);
  readonly pointer1 = new FakePointer(true);
  readonly pointer2 = new FakePointer(true);
  private readonly handlers = new Map<string, Handler>();
  private now = 0;

  on(name: string, handler: Handler, context: unknown): void {
    this.handlers.set(name, handler.bind(context));
  }
  move(pointer: FakePointer, x: number, y: number): void {
    Object.assign(pointer, { x, y });
    this.handlers.get('pointermove')!(pointer);
  }
  press(pointer: FakePointer, button = 0): void {
    this.hold(pointer, button);
    this.report(pointer);
  }
  /** The button is down, but only the screen above knows it yet. */
  hold(pointer: FakePointer, button = 0): void {
    Object.assign(pointer, { button, isDown: true, downTime: ++this.now });
  }
  report(pointer: FakePointer): void {
    this.handlers.get('pointerdown')!(pointer);
  }
}

const SELF = { x: 100, y: 100 };

function setup() {
  const plugin = new FakePlugin();
  const input = new PointerInput(plugin as unknown as Phaser.Input.InputPlugin, makeMap());
  return { plugin, input, fires: () => input.read(SELF).fire };
}

describe('mouse input', () => {
  it('stands still until the mouse has moved, then follows it in whole numbers inside the map', () => {
    const { plugin, input } = setup();
    input.begin();
    expect(input.read(SELF)).toEqual({ ...SELF, fire: false });
    plugin.move(plugin.mousePointer, 300.4, -20);
    expect(input.read(SELF)).toEqual({ x: 300, y: 0, fire: false });
  });

  it('does not shoot with the click that starts the run, but with the next one', () => {
    const { plugin, input, fires } = setup();
    plugin.press(plugin.mousePointer);
    input.begin();
    expect([fires(), fires()]).toEqual([false, false]);
    plugin.mousePointer.isDown = false;
    expect(fires()).toBe(false);
    plugin.press(plugin.mousePointer);
    expect(fires()).toBe(true);
  });

  it('does not shoot with a click on the screen above that arrives after the start', () => {
    const { plugin, input, fires } = setup();
    plugin.hold(plugin.mousePointer);
    input.begin();
    plugin.report(plugin.mousePointer);
    expect([fires(), fires()]).toEqual([false, false]);
    plugin.mousePointer.isDown = false;
    expect(fires()).toBe(false);
    plugin.press(plugin.mousePointer);
    expect(fires()).toBe(true);
  });

  it('shoots with a new press even if nobody read the input since the window lost focus', () => {
    const { plugin, input, fires } = setup();
    plugin.press(plugin.mousePointer);
    input.mute();
    expect(fires()).toBe(false);
    plugin.press(plugin.mousePointer);
    expect(fires()).toBe(true);
  });

  it('does not shoot with the right button', () => {
    const { plugin, fires } = setup();
    plugin.press(plugin.mousePointer, 2);
    expect(fires()).toBe(false);
  });
});

describe('the pause button', () => {
  const { x, y, w, h } = HUD.pause;
  const middle = [x + w / 2, y + h / 2] as const;

  it('stops the character and its fire while the cursor is over it', () => {
    const { plugin, input } = setup();
    plugin.move(plugin.mousePointer, 300, 300);
    plugin.press(plugin.mousePointer);
    expect(input.read(SELF)).toEqual({ x: 300, y: 300, fire: true });
    plugin.move(plugin.mousePointer, ...middle);
    expect(input.read(SELF)).toEqual({ ...SELF, fire: false });
    plugin.move(plugin.mousePointer, x - 60, y + h + 60);
    expect(input.read(SELF)).toMatchObject({ x: x - 60, y: y + h + 60 });
  });

  it('never shoots with a press that began on it, also after the cursor has left it', () => {
    const { plugin, fires } = setup();
    plugin.move(plugin.mousePointer, ...middle);
    plugin.press(plugin.mousePointer);
    expect(fires()).toBe(false);
    plugin.move(plugin.mousePointer, 300, 300);
    expect([fires(), fires()]).toEqual([false, false]);
    plugin.mousePointer.isDown = false;
    expect(fires()).toBe(false);
    plugin.press(plugin.mousePointer);
    expect(fires()).toBe(true);
  });
});

describe('touch input', () => {
  it('moves with the first finger and shoots with the second, while the starting finger stays down', () => {
    const { plugin, input, fires } = setup();
    plugin.press(plugin.pointer1);
    input.begin();
    plugin.move(plugin.pointer1, 500, 400);
    expect(input.read(SELF)).toEqual({ x: 500, y: 400, fire: false });
    plugin.press(plugin.pointer2);
    expect(input.read(SELF)).toEqual({ x: 500, y: 400, fire: true });
    plugin.pointer2.isDown = false;
    expect(fires()).toBe(false);
  });
});
