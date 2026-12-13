import { chordById } from './chords';
import type { RealizedChord } from './progressions';
import { totalBeats } from './progressions';
import type { RhythmPattern } from './rhythm';

export type Instrument = 'piano' | 'bass' | 'upright' | 'kick' | 'snare' | 'hat' | 'click';

export interface TimedEvent {
  time: number; // seconds
  notes: number[];
  dur: number; // seconds
  vel: number;
  /** Defaults to piano. */
  inst?: Instrument;
}

export interface Marker {
  time: number;
  index: number;
}

export interface Arrangement {
  events: TimedEvent[];
  markers: Marker[];
  lengthSec: number;
}

/** Turn realized chords + right-hand voicings + a rhythm pattern into timed events at a tempo. */
export function arrangeProgression(chords: RealizedChord[], rh: number[][], pattern: RhythmPattern, bpm: number): Arrangement {
  const spb = 60 / bpm;
  const events: TimedEvent[] = [];
  const markers: Marker[] = [];
  chords.forEach((ch, i) => {
    markers.push({ time: ch.startBeat * spb, index: i });
    const minor = chordById(ch.quality).intervals.includes('3m');
    for (const e of pattern.gen({ rh: rh[i], bass: ch.bass, beats: ch.beats, minor })) {
      events.push({ time: (ch.startBeat + e.t) * spb, notes: e.notes, dur: e.d * spb, vel: e.v });
    }
  });
  events.sort((a, b) => a.time - b.time);
  return { events, markers, lengthSec: totalBeats(chords) * spb };
}

/** A scale or melody as even notes, one marker per note. */
export function arrangeLine(midis: number[], bpm: number, notesPerBeat = 2): Arrangement {
  const step = 60 / bpm / notesPerBeat;
  return {
    events: midis.map((m, i) => ({ time: i * step, notes: [m], dur: step * 0.95, vel: 0.7 })),
    markers: midis.map((_, i) => ({ time: i * step, index: i })),
    lengthSec: midis.length * step,
  };
}
