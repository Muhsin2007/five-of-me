/**
 * The music: a loop of four bars, written as numbers for this game. In the menu
 * a quiet pad and single notes. In a run one layer per member of the team, so
 * round 5 sounds like five of you.
 */

const STEP = 0.3125;
const STEPS = 32;
/** Notes are handed to the browser this many seconds early, so that a slow frame cannot delay them. */
const AHEAD = 0.25;
export const LAYERS = 5;

/** In semitones above A2. One chord per bar. */
const CHORDS = [[0, 7, 10, 15], [-4, 3, 8, 12], [-7, 0, 5, 10], [-5, 2, 7, 14]] as const;
const ARPEGGIO = [0, 2, 1, 3, 2, 0, 3, 1] as const;

const hertz = (semitones: number): number => 110 * 2 ** (semitones / 12);

export class Music {
  /** 0 is the menu, 1 to 5 the size of the team. */
  private layers = 0;
  private step = 0;
  private next = 0;

  constructor(
    private readonly context: BaseAudioContext,
    private readonly out: AudioNode,
    private readonly noise: AudioBuffer,
  ) {}

  /** The new layer comes in with the next note. Going from the menu into a run starts the loop again. */
  setLayers(layers: number): void {
    if ((layers === 0) !== (this.layers === 0)) this.step = 0;
    this.layers = Math.max(0, Math.min(layers, LAYERS));
  }

  /** Call once per frame. */
  update(until = this.context.currentTime + AHEAD): void {
    const { currentTime } = this.context;
    // After a stall the missed notes are dropped instead of played all at once.
    if (this.next < currentTime) this.next = currentTime + 0.03;
    while (this.next < until) {
      this.playStep(this.step, this.next);
      this.step = (this.step + 1) % STEPS;
      this.next += STEP;
    }
  }

  private playStep(step: number, at: number): void {
    const chord = CHORDS[Math.floor(step / 8)]!;
    const beat = step % 8;
    if (this.layers === 0) {
      if (beat === 0) for (const tone of chord) this.note('sine', hertz(tone + 12), at, 2.6, 0.05, 0.6);
      if (beat === 3 || beat === 6) this.note('triangle', hertz(chord[beat === 3 ? 2 : 1]! + 24), at, 0.9, 0.05);
      return;
    }
    if (beat % 3 === 0) this.note('triangle', hertz(chord[0]), at, 0.32, 0.2);
    if (this.layers >= 2 && beat % 2 === 1) this.hat(at);
    if (this.layers >= 3) this.note('triangle', hertz(chord[ARPEGGIO[beat]!]! + 12), at, 0.24, 0.08);
    if (this.layers >= 4) {
      if (beat % 4 === 0) this.note('sine', 120, at, 0.2, 0.26, 0.004, 45);
      if (beat === 0) for (const tone of chord.slice(1)) this.note('sine', hertz(tone + 12), at, 2.4, 0.035, 0.4);
    }
    if (this.layers >= 5) this.note('square', hertz(chord[(beat * 3 + 1) % 4]! + 24), at + STEP / 2, 0.12, 0.022);
  }

  private note(wave: OscillatorType, pitch: number, at: number, length: number, gain: number, attack = 0.008, to = pitch): void {
    const oscillator = this.context.createOscillator();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(pitch, at);
    if (to !== pitch) oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
    this.shape(oscillator, at, length, gain, attack);
  }

  private hat(at: number): void {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6000;
    source.connect(filter);
    this.shape(source, at, 0.05, 0.05, 0.002, filter);
  }

  private shape(
    source: AudioScheduledSourceNode, at: number, length: number, gain: number, attack: number, last: AudioNode = source,
  ): void {
    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(gain, at + attack);
    envelope.gain.linearRampToValueAtTime(0, at + length);
    last.connect(envelope).connect(this.out);
    source.start(at);
    source.stop(at + length + 0.02);
    source.onended = () => envelope.disconnect();
  }
}
