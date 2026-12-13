import * as Tone from 'tone';
import type { Arrangement, Instrument as Inst } from '@/theory/arrange';

/**
 * Audio engine. Uses the Salamander Grand Piano samples (CC-BY 3.0, hosted by the Tone.js project)
 * and falls back to a local synthesiser if the samples cannot be loaded (for example, offline).
 */

export type AudioStatus = 'idle' | 'loading' | 'piano' | 'synth';

interface Instrument {
  attack(notes: string[], time?: number, vel?: number): void;
  release(notes: string[], time?: number): void;
  play(notes: string[], dur: number, time?: number, vel?: number): void;
  releaseAll(): void;
}

const SAMPLE_BASE = 'https://tonejs.github.io/audio/salamander/';

let instrument: Instrument | null = null;
let loading: Promise<Instrument> | null = null;
let status: AudioStatus = 'idle';
const statusListeners = new Set<(s: AudioStatus) => void>();

function setStatus(s: AudioStatus) {
  status = s;
  statusListeners.forEach((fn) => fn(s));
}

export function onAudioStatus(fn: (s: AudioStatus) => void): () => void {
  statusListeners.add(fn);
  fn(status);
  return () => statusListeners.delete(fn);
}

function sampleUrls(): Record<string, string> {
  const urls: Record<string, string> = { A0: 'A0.mp3', C8: 'C8.mp3' };
  for (let o = 1; o <= 7; o++) {
    urls[`C${o}`] = `C${o}.mp3`;
    urls[`D#${o}`] = `Ds${o}.mp3`;
    urls[`F#${o}`] = `Fs${o}.mp3`;
    urls[`A${o}`] = `A${o}.mp3`;
  }
  return urls;
}

function wrap(src: Tone.Sampler | Tone.PolySynth): Instrument {
  return {
    attack: (n, t, v) => src.triggerAttack(n, t, v),
    release: (n, t) => src.triggerRelease(n, t),
    play: (n, d, t, v) => src.triggerAttackRelease(n, d, t, v),
    releaseAll: () => src.releaseAll(),
  };
}

function synth(): Instrument {
  const s = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.005, decay: 0.4, sustain: 0.25, release: 1.2 },
  }).toDestination();
  s.volume.value = -10;
  return wrap(s);
}

async function load(): Promise<Instrument> {
  setStatus('loading');
  try {
    const sampler = new Tone.Sampler({ urls: sampleUrls(), baseUrl: SAMPLE_BASE, release: 1.2 }).toDestination();
    await Promise.race([
      Tone.loaded(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Sample load timed out')), 10000)),
    ]);
    setStatus('piano');
    return wrap(sampler);
  } catch (err) {
    console.warn('Piano samples unavailable; using synthesiser.', err);
    setStatus('synth');
    return synth();
  }
}

/** Must be called from a user gesture the first time (browser autoplay rules). */
export async function ensureAudio(): Promise<Instrument> {
  await Tone.start();
  if (instrument) return instrument;
  if (!loading) loading = load().then((i) => (instrument = i));
  return loading;
}

const name = (m: number) => Tone.Frequency(m, 'midi').toNote();

// ---- Live playing (virtual keyboard, computer keyboard, future MIDI) ----

let sustain = false;
const held = new Set<number>();
const sustained = new Set<number>();

export function setSustain(on: boolean) {
  sustain = on;
  if (!on && instrument) {
    const toRelease = [...sustained].filter((m) => !held.has(m));
    if (toRelease.length) instrument.release(toRelease.map(name));
    sustained.clear();
  }
}

export async function noteOn(midi: number, velocity = 0.75) {
  const inst = await ensureAudio();
  held.add(midi);
  sustained.delete(midi);
  inst.attack([name(midi)], undefined, velocity);
}

export function noteOff(midi: number) {
  held.delete(midi);
  if (!instrument) return;
  if (sustain) sustained.add(midi);
  else instrument.release([name(midi)]);
}

/** Play notes together for a fixed duration (seconds). */
export async function playNotes(midis: number[], dur = 1.2, velocity = 0.7) {
  const inst = await ensureAudio();
  inst.play(midis.map(name), dur, undefined, velocity);
}

// ---- Backing band ----
// Recorded electric bass (Karoryfer) and upright bass (VSO2) from the tonejs-instruments collection
// (CC-BY 3.0), and an acoustic drum kit from the Tone.js audio repository, bundled under /audio.
// If they cannot load, the band falls back to synthesised sounds.

type Voice = (note: string, dur: number, time: number, vel: number) => void;
interface Band { voices: Record<Exclude<Inst, 'piano'>, Voice>; bus: Tone.Volume }
let band: Band | null = null;
let bandLoading: Promise<Band> | null = null;
let bandDb = 0;

const BASS_E = ['E1', 'G1', 'A#1', 'C#2', 'E2', 'G2', 'A#2', 'C#3', 'E3'];
const BASS_U = ['G1', 'A#1', 'C2', 'D2', 'E2', 'F#2', 'G#2', 'A2', 'C#3', 'E3'];
const file = (n: string) => `${n.replace('#', 's')}.mp3`;
const urls = (notes: string[]) => Object.fromEntries(notes.map((n) => [n, file(n)]));

function busChain(): Tone.Volume {
  const reverb = new Tone.Reverb({ decay: 1.4, preDelay: 0.01, wet: 0.14 }).toDestination();
  const comp = new Tone.Compressor({ threshold: -18, ratio: 3, attack: 0.01, release: 0.2 }).connect(reverb);
  return new Tone.Volume(-3 + bandDb).connect(comp);
}

function clickVoice(bus: Tone.Volume): Voice {
  const click = new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.02 } }).connect(bus);
  click.volume.value = -6;
  return (n, d, t, v) => click.triggerAttackRelease(n, d, t, v);
}

async function sampledBand(): Promise<Band> {
  const bus = busChain();
  const make = (opts: Partial<Tone.SamplerOptions>, db: number) => { const sm = new Tone.Sampler(opts).connect(bus); sm.volume.value = db; return sm; };
  const electric = make({ urls: urls(BASS_E), baseUrl: '/audio/bass-electric/', release: 0.12 }, -2);
  const upright = make({ urls: urls(BASS_U), baseUrl: '/audio/bass-upright/', release: 0.25 }, 0);
  const kick = make({ urls: { C3: 'kick.mp3' }, baseUrl: '/audio/drums/' }, -3);
  const snare = make({ urls: { C3: 'snare.mp3' }, baseUrl: '/audio/drums/' }, -7);
  const hat = make({ urls: { C3: 'hihat.mp3' }, baseUrl: '/audio/drums/' }, -15);
  await Promise.race([Tone.loaded(), new Promise((_, rej) => setTimeout(() => rej(new Error('Band samples timed out')), 8000))]);
  const drum = (sm: Tone.Sampler): Voice => (_n, _d, t, v) => sm.triggerAttack('C3', t, v);
  return {
    bus,
    voices: {
      bass: (n, d, t, v) => electric.triggerAttackRelease(n, d, t, v),
      upright: (n, d, t, v) => upright.triggerAttackRelease(n, d, t, v),
      kick: drum(kick), snare: drum(snare), hat: drum(hat), click: clickVoice(bus),
    },
  };
}

function synthBand(): Band {
  const bus = busChain();
  const bass = new Tone.MonoSynth({
    oscillator: { type: 'triangle' },
    filter: { Q: 1, type: 'lowpass', rolloff: -24 },
    envelope: { attack: 0.005, decay: 0.25, sustain: 0.6, release: 0.15 },
    filterEnvelope: { attack: 0.005, decay: 0.18, sustain: 0.2, release: 0.2, baseFrequency: 90, octaves: 2 },
  }).connect(bus);
  const kick = new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 6, envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.1 } }).connect(bus);
  const snare = new Tone.NoiseSynth({ envelope: { attack: 0.001, decay: 0.14, sustain: 0 } }).connect(new Tone.Filter(1800, 'bandpass').connect(bus));
  snare.volume.value = -10;
  const hat = new Tone.NoiseSynth({ envelope: { attack: 0.001, decay: 0.03, sustain: 0 } }).connect(new Tone.Filter(8000, 'highpass').connect(bus));
  hat.volume.value = -20;
  const b: Voice = (n, d, t, v) => bass.triggerAttackRelease(n, d, t, v);
  return {
    bus,
    voices: {
      bass: b, upright: b,
      kick: (_n, d, t, v) => kick.triggerAttackRelease('C1', d, t, v),
      snare: (_n, d, t, v) => snare.triggerAttackRelease(d, t, v),
      hat: (_n, d, t, v) => hat.triggerAttackRelease(d, t, v),
      click: clickVoice(bus),
    },
  };
}

async function getBand(): Promise<Band> {
  if (band) return band;
  if (!bandLoading) {
    bandLoading = sampledBand().catch((err) => { console.warn('Band samples unavailable; using synthesisers.', err); return synthBand(); })
      .then((b) => (band = b));
  }
  return bandLoading;
}

/** Start loading the band's samples early (safe before the first user gesture). */
export function preloadBand() { void getBand(); }

/** Band level in decibels relative to the default (0). */
export function setBandVolume(db: number) {
  bandDb = db;
  if (band) band.bus.volume.value = -3 + db;
}

// ---- Sequenced playback ----

let part: Tone.Part | null = null;
let endId: number | null = null;

export interface PlayOptions {
  loop?: boolean;
  /** Where a loop restarts (seconds); lets a count-in play only once. */
  loopStart?: number;
  onMarker?: (index: number) => void;
  onEnd?: () => void;
}

export async function playArrangement(arr: Arrangement, opts: PlayOptions = {}) {
  const inst = await ensureAudio();
  stopPlayback();
  const transport = Tone.getTransport();
  transport.position = 0;

  const needsBand = arr.events.some((e) => e.inst && e.inst !== 'piano');
  const b = needsBand ? await getBand() : null;
  type Ev = { notes: number[]; dur: number; vel: number; inst?: Inst };
  part = new Tone.Part((time, ev: Ev) => {
    try {
      const which = ev.inst ?? 'piano';
      if (which === 'piano') inst.play(ev.notes.map(name), ev.dur, time, ev.vel);
      else b!.voices[which](name(ev.notes[0]), ev.dur, time, ev.vel);
    } catch (err) {
      console.warn('Skipped a note', err);
    }
  }, arr.events.map((e) => [e.time, { notes: e.notes, dur: e.dur, vel: e.vel, inst: e.inst }] as [number, Ev]));
  part.start(0);

  for (const m of arr.markers) {
    transport.schedule((time) => Tone.getDraw().schedule(() => opts.onMarker?.(m.index), time), m.time);
  }

  if (opts.loop) {
    transport.loop = true;
    transport.loopStart = opts.loopStart ?? 0;
    transport.loopEnd = arr.lengthSec;
  } else {
    transport.loop = false;
    endId = transport.schedule((time) => Tone.getDraw().schedule(() => { stopPlayback(); opts.onEnd?.(); }, time), arr.lengthSec + 0.05);
  }
  transport.start('+0.05');
}

export function stopPlayback() {
  const transport = Tone.getTransport();
  transport.stop();
  transport.cancel(0);
  transport.loop = false;
  if (endId !== null) endId = null;
  if (part) {
    part.dispose();
    part = null;
  }
  instrument?.releaseAll();
}
