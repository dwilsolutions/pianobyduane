/** Turn bar notation into something the piano can play. */
import { Note } from 'tonal';
import type { Arrangement, TimedEvent } from '@/theory/arrange';
import { voiceLead, type RealizedChord } from '@/theory/progressions';
import { parseChord, songTimeline, suffixIntervals } from './chart';

const pc = (n: string) => ((Note.chroma(n) ?? 0) + 12) % 12;

export function realizeSymbol(symbol: string, startBeat = 0, beats = 4): RealizedChord | null {
  const c = parseChord(symbol);
  if (!c) return null;
  const root = Note.simplify(c.root);
  const spelled = suffixIntervals(c.suffix).map((iv) => Note.simplify(Note.transpose(`${root}3`, iv)));
  return { numeral: '', root, symbol, notes: spelled.map((n) => Note.pitchClass(n)), spelled, bass: 36 + pc(c.bass ?? root), beats, startBeat, quality: c.suffix };
}

/** Notes for one chord on its own: bass plus a close voicing around middle C. */
export function chordNotes(symbol: string): number[] {
  const ch = realizeSymbol(symbol);
  if (!ch) return [];
  return [ch.bass, ...voiceLead([ch])[0]];
}

export interface PlayPart { bars: string; offsetBars?: number }

/**
 * Chords of one or more sections played in turn: bass on each change, right hand voice-led.
 * Markers carry the bar number across all parts (0-based) so the page can follow along.
 */
export function arrangeBars(parts: PlayPart[], beatsPerBar: number, bpm: number): Arrangement {
  const spb = 60 / bpm;
  const chords: RealizedChord[] = [];
  const barStarts: number[] = [];
  let beatOffset = 0;
  for (const part of parts) {
    const tl = songTimeline('', part.bars, beatsPerBar);
    const barsInPart = tl.length ? tl[tl.length - 1].bar + 1 : 0;
    for (let b = 0; b < barsInPart; b++) barStarts.push(beatOffset + b * beatsPerBar);
    for (const t of tl) {
      const ch = realizeSymbol(t.chord, beatOffset + t.startBeat, t.beats);
      if (ch) chords.push(ch);
    }
    beatOffset += barsInPart * beatsPerBar;
  }
  const rh = chords.length ? voiceLead(chords) : [];
  const events: TimedEvent[] = [];
  chords.forEach((ch, i) => {
    const dur = ch.beats * spb * 0.95;
    events.push({ time: ch.startBeat * spb, notes: [ch.bass], dur, vel: 0.62 });
    events.push({ time: ch.startBeat * spb + 0.02, notes: rh[i], dur, vel: 0.55 });
  });
  return { events, markers: barStarts.map((b, i) => ({ time: b * spb, index: i })), lengthSec: beatOffset * spb };
}
