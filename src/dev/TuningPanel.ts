import { FLOW, SIM, isTuned } from '../config';

/**
 * Development builds only: change numbers while the game runs. Opened with F2.
 * A run played with changed numbers is a practice run and is never saved.
 */

type Numbers = Record<string, number>;
const TARGETS: Record<'SIM' | 'FLOW', Numbers> = { SIM: SIM as unknown as Numbers, FLOW: FLOW as unknown as Numbers };

interface Field {
  readonly group: 'SIM' | 'FLOW';
  readonly key: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

const field = (group: Field['group'], key: string, min: number, max: number, step = 1): Field =>
  ({ group, key, min, max, step });

const FIELDS: readonly Field[] = [
  field('SIM', 'guardAimTicks', 6, 90),
  field('SIM', 'guardLingerTicks', 0, 180),
  field('SIM', 'guardVisionRange', 200, 900, 10),
  field('SIM', 'guardConeCos', 0.5, 0.99, 0.005),
  field('SIM', 'sniperVisionRange', 200, 1600, 10),
  field('SIM', 'sniperConeCos', 0.9, 0.999, 0.001),
  field('SIM', 'sniperAimTicks', 6, 120),
  field('SIM', 'shieldFrontCos', -0.9, 0.99, 0.01),
  field('SIM', 'scoutAlarmRange', 100, 1000, 10),
  field('SIM', 'alarmWatchTicks', 0, 300),
  field('SIM', 'guardRadius', 10, 40),
  field('SIM', 'guardPatrolSpeed', 0.5, 5, 0.1),
  field('SIM', 'memberSpeed', 2, 9, 0.1),
  field('SIM', 'memberShotRange', 150, 900, 10),
  field('SIM', 'memberSettleTicks', 0, 45),
  field('SIM', 'memberFireIntervalTicks', 5, 60),
  field('SIM', 'captureTicks', 30, 360, 5),
  field('SIM', 'roundTicks', 300, 1800, 30),
  field('FLOW', 'afterDeathSpeed', 1, 8, 0.5),
  field('FLOW', 'transitionMs', 200, 1500, 50),
];
const DEFAULTS = new Map(FIELDS.map((f) => [f, TARGETS[f.group][f.key]!]));

const STYLE = `
  #tuning { position: fixed; top: 8px; right: 8px; padding: 12px; width: 400px; max-height: calc(100vh - 40px);
    overflow: auto; background: #10131bf0; color: #fff; font: 13px system-ui, sans-serif; border-radius: 8px; touch-action: auto; }
  #tuning[hidden] { display: none; }
  /* The list scrolls, so that the panel never grows over the buttons of the game below it. */
  #tuning .fields { max-height: min(390px, 50vh); overflow: auto; }
  #tuning label { display: grid; grid-template-columns: 170px 1fr 70px; gap: 8px; align-items: center; margin: 4px 0; }
  #tuning .changed { color: #ffe14a; }
  #tuning input[type=number] { width: 64px; }
  #tuning button { margin: 8px 6px 0 0; padding: 6px 10px; }`;

export class TuningPanel {
  private readonly root = document.createElement('div');
  private readonly status = document.createElement('p');
  private readonly rows: (() => void)[] = [];

  constructor(private readonly restartRound: () => void) {
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.root.id = 'tuning';
    this.root.hidden = true;
    const title = document.createElement('strong');
    title.textContent = 'Tuning panel (F2)';
    const fields = document.createElement('div');
    fields.className = 'fields';
    fields.append(...FIELDS.map((f) => this.createRow(f)));
    this.root.append(title, this.status, fields,
      this.createButton('Restart round', () => this.restartRound()),
      this.createButton('Reset to defaults', () => this.reset()),
      this.createButton('Copy JSON', () => void this.copy()));
    document.body.append(style, this.root);

    // The game listens on the window. Nothing that happens in the panel may reach it.
    // The end of a press may: it could have started in the game.
    for (const type of ['mousedown', 'mousemove', 'touchstart', 'touchmove', 'keydown', 'keyup']) {
      this.root.addEventListener(type, (event) => event.stopPropagation());
    }
    // A click on the game does not take the focus away by itself, and the keys would stay in the panel.
    window.addEventListener('mousedown', ({ target }) => {
      const { activeElement } = document;
      if (activeElement instanceof HTMLElement && this.root.contains(activeElement) && !this.root.contains(target as Node)) activeElement.blur();
    }, { capture: true });
    window.addEventListener('keydown', (event) => {
      if (event.code !== 'F2') return;
      event.preventDefault();
      this.root.hidden = !this.root.hidden;
    }, { capture: true });
    this.refresh();
  }

  private createRow(f: Field): HTMLElement {
    const row = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = f.key;
    const inputs = ['range', 'number'].map((type) => {
      const input = document.createElement('input');
      Object.assign(input, { type, min: String(f.min), max: String(f.max), step: type === 'number' ? 'any' : String(f.step) });
      input.name = `${f.key} ${type}`;
      input.addEventListener(type === 'range' ? 'input' : 'change', () => this.change(f, input.valueAsNumber));
      return input;
    });
    row.append(name, ...inputs);
    this.rows.push(() => {
      const value = TARGETS[f.group][f.key]!;
      name.className = value === DEFAULTS.get(f) ? '' : 'changed';
      for (const input of inputs) input.value = String(value);
    });
    return row;
  }

  private createButton(text: string, onClick: () => void): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', () => {
      // Otherwise the space bar would press it again later.
      button.blur();
      onClick();
    });
    return button;
  }

  private change(f: Field, value: number): void {
    if (Number.isFinite(value)) TARGETS[f.group][f.key] = Math.min(f.max, Math.max(f.min, value));
    this.refresh();
  }

  private reset(): void {
    for (const [f, value] of DEFAULTS) TARGETS[f.group][f.key] = value;
    this.refresh();
  }

  private values(): Record<Field['group'], Numbers> {
    const all: Record<Field['group'], Numbers> = { SIM: {}, FLOW: {} };
    for (const f of FIELDS) all[f.group][f.key] = TARGETS[f.group][f.key]!;
    return all;
  }

  private async copy(): Promise<void> {
    const text = JSON.stringify(this.values(), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      this.status.textContent = 'Copied';
    } catch {
      // The clipboard needs permission. The text can still be taken from here.
      window.prompt('Copy the values', text);
    }
  }

  private refresh(): void {
    this.rows.forEach((show) => show());
    this.status.textContent = isTuned()
      ? 'Changed values: this run will not be saved'
      : 'Default values. A run that was played with changed values is still not saved.';
  }
}
