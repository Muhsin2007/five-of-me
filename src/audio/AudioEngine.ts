import { Music } from './Music';
import { SOUNDS, lengthOf, type Cue, type Part, type Sound } from './sounds';

export interface Levels {
  /** 0 to 1. */
  readonly music: number;
  /** 0 to 1. */
  readonly effects: number;
  readonly muted: boolean;
}

interface Voice {
  readonly sound: Sound;
  readonly out: GainNode;
  readonly end: number;
}

/** More than this at once is only noise. */
export const MAX_VOICES = 6;
/** Every change of volume takes a moment, because a jump can be heard as a click. */
const SMOOTH = 0.02;

/**
 * All sound of the game, synthesised with Web Audio. Browsers allow it only
 * after the first click: until unlock() has been called in one, and wherever
 * Web Audio is missing, every method quietly does nothing.
 */
export class AudioEngine {
  /** Set by development builds, so that tests can hear what is played. */
  onPlay: ((cue: Cue) => void) | null = null;

  private context: BaseAudioContext | null = null;
  private levels: Levels = { music: 0.5, effects: 0.8, muted: false };
  private layers = 0;
  private tension = 0;
  private voices: Voice[] = [];
  private readonly lastPlayed = new Map<Cue, number>();
  private noise!: AudioBuffer;
  private musicOut!: GainNode;
  private effectsOut!: GainNode;
  private drone!: { readonly oscillator: OscillatorNode; readonly gain: GainNode };
  private music!: Music;
  private failed = false;

  constructor(private readonly open: () => BaseAudioContext = () => new AudioContext()) {}

  get state(): 'locked' | AudioContextState {
    return this.context?.state ?? 'locked';
  }

  get playing(): number {
    return this.voices.length;
  }

  /** Call it from every click and key press: only then may a browser start the sound. */
  unlock(): void {
    if (!this.context && !this.failed) {
      try {
        this.build(this.open());
      } catch (error) {
        this.failed = true;
        console.warn('This browser has no Web Audio, so the game stays silent.', error);
      }
    }
    if (this.context?.state === 'suspended') this.wake();
  }

  /** While the tab is hidden nothing may sound. */
  sleep(): void {
    this.live?.suspend().catch(() => {});
  }

  wake(): void {
    this.live?.resume().catch(() => {});
  }

  /** Null while locked, and for the OfflineAudioContext of the tests, which has no close(). */
  private get live(): AudioContext | null {
    return this.context && 'close' in this.context ? this.context as AudioContext : null;
  }

  setLevels(levels: Levels): void {
    this.levels = levels;
    this.applyLevels();
  }

  /** 0 is the music of the menus, 1 to 5 the size of the team. */
  setMusic(layers: number): void {
    this.layers = layers;
    if (this.context) this.music.setLayers(layers);
  }

  /** How close a guard is to shooting, 0 to 1. Rises in pitch and volume. */
  setTension(level: number): void {
    if (level === this.tension) return;
    this.tension = level;
    if (!this.context) return;
    const now = this.context.currentTime;
    this.drone.gain.gain.setTargetAtTime(level === 0 ? 0 : 0.05 + 0.13 * level, now, SMOOTH);
    this.drone.oscillator.frequency.setTargetAtTime(150 + 330 * level * level, now, SMOOTH);
  }

  play(cue: Cue, pitch = 1): void {
    if (!this.context) return;
    const sound = SOUNDS[cue];
    const now = this.context.currentTime;
    if (now - (this.lastPlayed.get(cue) ?? -Infinity) < sound.gap) return;
    this.voices = this.voices.filter((voice) => voice.end > now);
    if (this.voices.length >= MAX_VOICES && !this.makeRoom(sound.priority, now)) return;

    this.lastPlayed.set(cue, now);
    const out = this.context.createGain();
    out.connect(this.effectsOut);
    let last: AudioScheduledSourceNode | null = null;
    let lastEnd = 0;
    for (const part of sound.parts) {
      const source = this.playPart(part, pitch, now, out);
      const end = (part.at ?? 0) + part.length;
      if (end > lastEnd) [last, lastEnd] = [source, end];
    }
    if (last) last.onended = () => out.disconnect();
    this.voices.push({ sound, out, end: now + lengthOf(sound) });
    this.onPlay?.(cue);
  }

  /** The game is paused or over: only the sounds of the menus may go on. */
  silenceGame(): void {
    this.setTension(0);
    if (!this.context) return;
    const now = this.context.currentTime;
    for (const voice of this.voices) if (!voice.sound.menu) this.fade(voice, now);
    this.voices = this.voices.filter((voice) => voice.sound.menu);
  }

  /** Call once per frame. */
  update(): void {
    if (this.context?.state === 'running') this.music.update();
  }

  /** `context` can also be an OfflineAudioContext, with which tests measure the result. */
  private build(context: BaseAudioContext): void {
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    // The last step bends every peak that is left, so the output can never clip.
    const ceiling = context.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => 0.95 * Math.tanh((i - 512) / 512 / 0.95));
    const master = context.createGain();
    master.gain.value = 0.8;
    master.connect(limiter).connect(ceiling).connect(context.destination);

    this.musicOut = context.createGain();
    this.musicOut.gain.value = 0;
    this.musicOut.connect(master);
    this.effectsOut = context.createGain();
    this.effectsOut.gain.value = 0;
    this.effectsOut.connect(master);

    this.noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    const oscillator = context.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = 150;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = context.createGain();
    gain.gain.value = 0;
    oscillator.connect(filter).connect(gain).connect(this.effectsOut);
    oscillator.start();
    this.drone = { oscillator, gain };

    this.music = new Music(context, this.musicOut, this.noise);
    this.music.setLayers(this.layers);
    this.context = context;
    this.applyLevels();
  }

  private applyLevels(): void {
    if (!this.context) return;
    const { music, effects, muted } = this.levels;
    const now = this.context.currentTime;
    // Squared, because the ear hears volume roughly like that.
    this.musicOut.gain.setTargetAtTime(muted ? 0 : music * music, now, SMOOTH);
    this.effectsOut.gain.setTargetAtTime(muted ? 0 : effects * effects, now, SMOOTH);
  }

  private makeRoom(priority: number, now: number): boolean {
    const least = this.voices.reduce((a, b) => (b.sound.priority < a.sound.priority ? b : a));
    if (least.sound.priority > priority) return false;
    this.fade(least, now);
    this.voices = this.voices.filter((voice) => voice !== least);
    return true;
  }

  private fade({ out }: Voice, now: number): void {
    out.gain.setTargetAtTime(0, now, SMOOTH / 2);
  }

  private playPart(part: Part, pitch: number, now: number, out: AudioNode): AudioScheduledSourceNode {
    const context = this.context!;
    const start = now + (part.at ?? 0);
    const end = start + part.length;
    const from = part.from * pitch;
    const to = (part.to ?? part.from) * pitch;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(part.gain, start + 0.004);
    envelope.gain.linearRampToValueAtTime(0, end);
    envelope.connect(out);

    let source: AudioScheduledSourceNode;
    let frequency: AudioParam;
    if (part.wave === 'noise') {
      const noise = context.createBufferSource();
      noise.buffer = this.noise;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      frequency = filter.frequency;
      noise.connect(filter).connect(envelope);
      source = noise;
    } else {
      const oscillator = context.createOscillator();
      oscillator.type = part.wave;
      frequency = oscillator.frequency;
      oscillator.connect(envelope);
      source = oscillator;
    }
    frequency.setValueAtTime(from, start);
    if (to !== from) frequency.exponentialRampToValueAtTime(to, end);
    source.start(start);
    source.stop(end + 0.02);
    return source;
  }
}
