/** Turn bar notation into voiced chords: the same events drive the sound, the score and the keyboard. */
import { Note } from 'tonal';
import type { Arrangement, TimedEvent } from '@/theory/arrange';
import { rootPosition, voiceLead, type RealizedChord } from '@/theory/progressions';
import { romanNumeral } from '@/theory/roman';
import { parseChord, parseKey, songTimeline, suffixIntervals } from './chart';

const pc = (n: string) => ((Note.chroma(n) ?? 0) + 12) % 12;

export type Voicing = 'close' | 'root';

export function realizeSymbol(symbol: string, startBeat = 0, beats = 4): RealizedChord | null {
  const c = parseChord(symbol);
  if (!c) return null;
  const root = Note.simplify(c.root);
  const spelled = suffixIntervals(c.suffix).map((iv) => Note.simplify(Note.transpose(`${root}3`, iv)));
  // Bass between E2 and E♭3: the middle of the bass staff.
  const bass = 40 + ((pc(c.bass ?? root) - 4 + 12) % 12);
  return { numeral: '', root, symbol, notes: spelled.map((n) => Note.pitchClass(n)), spelled, bass, beats, startBeat, quality: c.suffix };
}

/** Name a midi note using the chord's own spelling (B♭ not A♯ in a B♭ chord). Returns e.g. "Bb3". */
export function spellMidi(midi: number, spellings: string[]): string {
  const match = spellings.find((n) => pc(n) === midi % 12);
  const name = match ? Note.pitchClass(match) : Note.pitchClass(Note.fromMidi(midi));
  let octave = Math.floor(midi / 12) - 1;
  if (/^Cb/.test(name)) octave += 1;
  if (/^B#/.test(name)) octave -= 1;
  return `${name}${octave}`;
}

export interface ScoreEvent {
  index: number;
  chord: string;
  roman: string;
  /** Bar number across all parts, from 0. */
  bar: number;
  /** Beat position from the start, and length in beats. */
  startBeat: number;
  beats: number;
  bass: number;
  rh: number[];
  bassName: string;
  rhNames: string[];
}

export interface PlayPart { bars: string; name?: string }

export interface Voiced {
  events: ScoreEvent[];
  barCount: number;
  /** Where each part starts (bar index) and its name, for labels. */
  partStarts: { bar: number; name?: string }[];
}

export function voiceParts(parts: PlayPart[], beatsPerBar: number, songKey: string, voicing: Voicing = 'close'): Voiced {
  const key = parseKey(songKey);
  const chords: { ch: RealizedChord; bar: number }[] = [];
  const partStarts: { bar: number; name?: string }[] = [];
  let barOffset = 0;
  for (const part of parts) {
    partStarts.push({ bar: barOffset, name: part.name });
    const tl = songTimeline('', part.bars, beatsPerBar);
    const barsInPart = tl.length ? tl[tl.length - 1].bar + 1 : 0;
    for (const t of tl) {
      const ch = realizeSymbol(t.chord, barOffset * beatsPerBar + t.startBeat, t.beats);
      if (ch) chords.push({ ch, bar: barOffset + t.bar });
    }
    barOffset += barsInPart;
  }
  const rhs = chords.length ? (voicing === 'root' ? rootPosition : voiceLead)(chords.map((c) => c.ch)) : [];
  const events = chords.map(({ ch, bar }, index): ScoreEvent => {
    const c = parseChord(ch.symbol)!;
    const bassName = Note.simplify(c.bass ?? ch.root);
    const spellings = [...ch.spelled, bassName];
    return {
      index, chord: ch.symbol, roman: romanNumeral(ch.symbol, key) ?? '', bar,
      startBeat: ch.startBeat, beats: ch.beats,
      bass: ch.bass, rh: rhs[index],
      bassName: spellMidi(ch.bass, spellings), rhNames: rhs[index].map((m) => spellMidi(m, spellings)),
    };
  });
  return { events, barCount: barOffset, partStarts };
}

/** The voiced chords as sound. Markers carry the event index so the page can follow along. */
export function arrange(v: Voiced, bpm: number): Arrangement {
  const spb = 60 / bpm;
  const events: TimedEvent[] = [];
  for (const e of v.events) {
    const dur = e.beats * spb * 0.95;
    events.push({ time: e.startBeat * spb, notes: [e.bass], dur, vel: 0.62 });
    events.push({ time: e.startBeat * spb + 0.02, notes: e.rh, dur, vel: 0.55 });
  }
  const last = v.events[v.events.length - 1];
  return { events, markers: v.events.map((e) => ({ time: e.startBeat * spb, index: e.index })), lengthSec: last ? (last.startBeat + last.beats) * spb : 0 };
}

/** Notes for one chord on its own: bass plus a close voicing around middle C. */
export function chordNotes(symbol: string): number[] {
  const ch = realizeSymbol(symbol);
  if (!ch) return [];
  return [ch.bass, ...voiceLead([ch])[0]];
}
