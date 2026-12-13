import { chordById, chordSymbol } from './chords';
import { midiOf, pitchClass, pretty, transpose, type Mode } from './notes';

export interface ProgChord {
  /** Display numeral, e.g. "IV7", "♭VII", "ii⁶" */
  numeral: string;
  /** Interval of the chord root above the tonic */
  interval: string;
  /** Chord type id from CHORDS */
  quality: string;
  beats: number;
  /** 0 = root position, 1 = first inversion, 2 = second inversion */
  inversion?: number;
}

export interface ProgressionDef {
  id: string;
  name: string;
  mode: Mode;
  description: string;
  chords: ProgChord[];
  /** Rhythm pattern ids; the first is the default */
  patterns: string[];
}

const c = (numeral: string, interval: string, quality: string, beats = 4, inversion?: number): ProgChord =>
  ({ numeral, interval, quality, beats, inversion });

export const PROGRESSIONS: ProgressionDef[] = [
  // Pop, rock, country, reggae
  { id: 'I-V-vi-IV', name: 'I–V–vi–IV', mode: 'major', patterns: ['ballad', 'pulse8', 'skank', 'block'],
    description: 'The most common pop progression of the last four decades. The drop from V to vi is the moment to listen for.',
    chords: [c('I', '1P', 'maj'), c('V', '5P', 'maj'), c('vi', '6M', 'min'), c('IV', '4P', 'maj')] },
  { id: 'vi-IV-I-V', name: 'vi–IV–I–V', mode: 'major', patterns: ['ballad', 'pulse8', 'arpeggio', 'block'],
    description: 'The same four chords starting on vi: the minor start gives a more wistful colour.',
    chords: [c('vi', '6M', 'min'), c('IV', '4P', 'maj'), c('I', '1P', 'maj'), c('V', '5P', 'maj')] },
  { id: 'I-vi-IV-V', name: 'I–vi–IV–V', mode: 'major', patterns: ['ballad', 'shuffle', 'block'],
    description: 'The 1950s "doo-wop" changes; still common in ballads and country.',
    chords: [c('I', '1P', 'maj'), c('vi', '6M', 'min'), c('IV', '4P', 'maj'), c('V', '5P', 'maj')] },
  { id: 'I-IV-V', name: 'I–IV–V', mode: 'major', patterns: ['pulse8', 'boogie', 'skank', 'block'],
    description: 'The three primary chords. The foundation of rock \'n\' roll, country, folk and reggae.',
    chords: [c('I', '1P', 'maj'), c('IV', '4P', 'maj'), c('V', '5P', 'maj'), c('IV', '4P', 'maj')] },
  { id: 'I-bVII-IV', name: 'I–♭VII–IV', mode: 'major', patterns: ['pulse8', 'block'],
    description: 'A Mixolydian rock move: the ♭VII borrows from the dominant scale instead of resolving through V.',
    chords: [c('I', '1P', 'maj'), c('♭VII', '7m', 'maj'), c('IV', '4P', 'maj', 8)] },

  // Blues
  { id: 'blues-12', name: 'Standard 12-bar blues', mode: 'major', patterns: ['shuffle', 'boogie', 'block'],
    description: 'Twelve bars: four on I, two on IV, two on I, then V–IV–I–V. Every chord is a dominant 7th.',
    chords: [c('I7', '1P', 'dom7', 16), c('IV7', '4P', 'dom7', 8), c('I7', '1P', 'dom7', 8),
      c('V7', '5P', 'dom7'), c('IV7', '4P', 'dom7'), c('I7', '1P', 'dom7'), c('V7', '5P', 'dom7')] },
  { id: 'blues-quick', name: 'Quick-change blues', mode: 'major', patterns: ['shuffle', 'boogie', 'block'],
    description: 'Moves to IV7 in bar 2 and back to I7 in bar 3, then follows the standard form.',
    chords: [c('I7', '1P', 'dom7'), c('IV7', '4P', 'dom7'), c('I7', '1P', 'dom7', 8), c('IV7', '4P', 'dom7', 8),
      c('I7', '1P', 'dom7', 8), c('V7', '5P', 'dom7'), c('IV7', '4P', 'dom7'), c('I7', '1P', 'dom7'), c('V7', '5P', 'dom7')] },
  { id: 'blues-jazz-turnaround', name: 'Jazz-blues turnaround', mode: 'major', patterns: ['shuffle', 'block'],
    description: 'Bars 11–12 as I7–VI7–ii7–V7: the turnaround that leads back to the top of the form.',
    chords: [c('I7', '1P', 'dom7', 2), c('VI7', '6M', 'dom7', 2), c('ii7', '2M', 'min7', 2), c('V7', '5P', 'dom7', 2)] },
  { id: 'jazz-blues', name: 'Jazz blues', mode: 'major', patterns: ['shuffle', 'block'],
    description: 'A 12-bar blues with IV in bar 2, a passing ♯iv°7, a ii–V into bar 9 and a turnaround.',
    chords: [c('I7', '1P', 'dom7'), c('IV7', '4P', 'dom7'), c('I7', '1P', 'dom7'), c('v7', '5P', 'min7', 2), c('I7', '1P', 'dom7', 2),
      c('IV7', '4P', 'dom7'), c('♯iv°7', '4A', 'dim7'), c('I7', '1P', 'dom7'), c('VI7', '6M', 'dom7'),
      c('ii7', '2M', 'min7'), c('V7', '5P', 'dom7'), c('I7', '1P', 'dom7', 2), c('VI7', '6M', 'dom7', 2), c('ii7', '2M', 'min7', 2), c('V7', '5P', 'dom7', 2)] },

  // R&B, soul, gospel, jazz
  { id: 'ii-V-I', name: 'ii–V–I', mode: 'major', patterns: ['block', 'bossa', 'ballad'],
    description: 'The central cadence of jazz, shared by gospel, R&B and bossa nova. Listen for the 7th of each chord falling a half step to the 3rd of the next.',
    chords: [c('ii7', '2M', 'min7'), c('V7', '5P', 'dom7'), c('Imaj7', '1P', 'maj7', 8)] },
  { id: 'Imaj7-vi7-ii7-V7', name: 'Imaj7–vi7–ii7–V7', mode: 'major', patterns: ['ballad', 'block', 'bossa'],
    description: 'A soul and R&B turnaround: the I–vi–ii–V movement with seventh-chord colour.',
    chords: [c('Imaj7', '1P', 'maj7'), c('vi7', '6M', 'min7'), c('ii7', '2M', 'min7'), c('V7', '5P', 'dom7')] },
  { id: 'minor-modal-vamp', name: 'Minor modal vamp (im9–♭VImaj7)', mode: 'minor', patterns: ['ballad', 'funk16', 'block'],
    description: 'A two-chord neo-soul vamp. The colour comes from the extensions and the groove rather than from functional resolution.',
    chords: [c('im9', '1P', 'min9', 8), c('♭VImaj7', '6m', 'maj7', 8)] },
  { id: 'I-vi-ii-V', name: 'I–vi–ii–V', mode: 'major', patterns: ['ballad', 'block', 'shuffle'],
    description: 'The turnaround heard in gospel, standards and early soul.',
    chords: [c('I', '1P', 'maj'), c('vi7', '6M', 'min7'), c('ii7', '2M', 'min7'), c('V7', '5P', 'dom7')] },
  { id: '3-6-2-5-1', name: 'iii–VI–ii–V–I (3–6–2–5–1)', mode: 'major', patterns: ['ballad', 'block'],
    description: 'The gospel "3-6-2-5-1": the VI7 is a secondary dominant pulling to ii.',
    chords: [c('iii7', '3M', 'min7', 2), c('VI7', '6M', 'dom7', 2), c('ii7', '2M', 'min7', 2), c('V7', '5P', 'dom7', 2), c('Imaj7', '1P', 'maj7', 8)] },
  { id: 'gospel-passing-dim', name: 'I–♯i°7–ii7–V7', mode: 'major', patterns: ['ballad', 'block'],
    description: 'A passing diminished chord connects I to ii with a chromatic bass line.',
    chords: [c('I', '1P', 'maj'), c('♯i°7', '1A', 'dim7'), c('ii7', '2M', 'min7'), c('V7', '5P', 'dom7')] },
  { id: 'iii-vi-ii-V', name: 'iii–vi–ii–V', mode: 'major', patterns: ['block', 'shuffle'],
    description: 'A chain of descending fifths into the dominant; the basis of many standards\' bridges and turnarounds.',
    chords: [c('iii7', '3M', 'min7'), c('vi7', '6M', 'min7'), c('ii7', '2M', 'min7'), c('V7', '5P', 'dom7')] },
  { id: 'rhythm-changes-a', name: 'Rhythm changes (A section)', mode: 'major', patterns: ['shuffle', 'block'],
    description: 'The eight-bar A section of rhythm changes: repeated I–VI–ii–V turnarounds, then I7–IV–♯iv°7.',
    chords: [c('I', '1P', 'maj6', 2), c('VI7', '6M', 'dom7', 2), c('ii7', '2M', 'min7', 2), c('V7', '5P', 'dom7', 2),
      c('I', '1P', 'maj6', 2), c('VI7', '6M', 'dom7', 2), c('ii7', '2M', 'min7', 2), c('V7', '5P', 'dom7', 2),
      c('I7', '1P', 'dom7'), c('IV', '4P', 'maj6', 2), c('♯iv°7', '4A', 'dim7', 2),
      c('I', '1P', 'maj6', 2), c('VI7', '6M', 'dom7', 2), c('ii7', '2M', 'min7', 2), c('V7', '5P', 'dom7', 2)] },

  // Funk
  { id: 'I7-IV7', name: 'I7–IV7 vamp', mode: 'major', patterns: ['funk16', 'block'],
    description: 'A two-chord dominant vamp; the interest is in the sixteenth-note rhythm.',
    chords: [c('I7', '1P', 'dom7', 8), c('IV7', '4P', 'dom7', 8)] },
  { id: 'i7-IV7', name: 'i7–IV7 (Dorian vamp)', mode: 'minor', patterns: ['funk16', 'bossa', 'block'],
    description: 'Minor i7 to a major IV7: the raised 6th of Dorian heard as the 3rd of IV7.',
    chords: [c('i7', '1P', 'min7', 8), c('IV7', '4P', 'dom7', 8)] },
  { id: 'one-chord', name: 'Single-chord groove (I9)', mode: 'major', patterns: ['funk16', 'block'],
    description: 'One chord, held for the whole groove. Rhythm, muting and register do all of the work.',
    chords: [c('I9', '1P', 'dom9', 16)] },

  // Latin
  { id: 'minor-ii-V-i', name: 'Minor iiø–V7–i', mode: 'minor', patterns: ['bossa', 'block'],
    description: 'The minor-key cadence: a half-diminished ii, an altered V and a minor tonic.',
    chords: [c('iiø7', '2M', 'half-dim'), c('V7alt', '5P', 'alt'), c('im7', '1P', 'min7', 8)] },
  { id: 'montuno-vamp', name: 'Montuno vamp (I–IV–V–IV)', mode: 'major', patterns: ['bossa', 'block'],
    description: 'A son-montuno cycle. Treat it as a clave-locked loop rather than a cadence.',
    chords: [c('I', '1P', 'maj', 2), c('IV', '4P', 'maj', 2), c('V', '5P', 'maj', 2), c('IV', '4P', 'maj', 2)] },

  // Reggae
  { id: 'minor-vamp', name: 'Repeating minor vamp (i–iv)', mode: 'minor', patterns: ['skank', 'block'],
    description: 'A minor two-chord loop, typical of roots reggae.',
    chords: [c('i', '1P', 'min', 8), c('iv', '4P', 'min', 8)] },

  // Classical
  { id: 'I-IV-V-I', name: 'I–IV–V–I', mode: 'major', patterns: ['block', 'arpeggio'],
    description: 'The authentic cadence with a subdominant approach: tonic, predominant, dominant, tonic.',
    chords: [c('I', '1P', 'maj'), c('IV', '4P', 'maj'), c('V', '5P', 'maj'), c('I', '1P', 'maj')] },
  { id: 'ii6-V-I', name: 'ii⁶–V⁷–I', mode: 'major', patterns: ['block', 'arpeggio'],
    description: 'ii in first inversion puts the 4th scale degree in the bass, moving up to the dominant root.',
    chords: [c('ii⁶', '2M', 'min', 4, 1), c('V⁷', '5P', 'dom7'), c('I', '1P', 'maj')] },
  { id: 'cadential-64', name: 'Cadential ⁶₄ (I–IV–I⁶₄–V–I)', mode: 'major', patterns: ['block', 'arpeggio'],
    description: 'The second-inversion tonic over the dominant bass is heard as a decoration of V, not as a tonic.',
    chords: [c('I', '1P', 'maj'), c('IV', '4P', 'maj'), c('I⁶₄', '1P', 'maj', 2, 2), c('V', '5P', 'maj', 2), c('I', '1P', 'maj')] },
  { id: 'fifths-sequence', name: 'Descending-fifths sequence', mode: 'major', patterns: ['block', 'arpeggio'],
    description: 'Roots fall by fifths through every diatonic chord: I–IV–vii°–iii–vi–ii–V–I.',
    chords: [c('I', '1P', 'maj', 2), c('IV', '4P', 'maj', 2), c('vii°', '7M', 'dim', 2), c('iii', '3M', 'min', 2),
      c('vi', '6M', 'min', 2), c('ii', '2M', 'min', 2), c('V', '5P', 'maj', 2), c('I', '1P', 'maj', 2)] },

  // Film
  { id: 'i-VI-III-VII', name: 'i–VI–III–VII', mode: 'minor', patterns: ['arpeggio', 'ballad', 'block'],
    description: 'The Aeolian cinematic loop (i–♭VI–♭III–♭VII in major-key terms).',
    chords: [c('i', '1P', 'min'), c('VI', '6m', 'maj'), c('III', '3m', 'maj'), c('VII', '7m', 'maj')] },
  { id: 'lydian-ostinato', name: 'Modal ostinato (Lydian I–II)', mode: 'major', patterns: ['arpeggio', 'block'],
    description: 'I to a major II over a sustained tonic feel: the ♯4 of Lydian is the 3rd of II.',
    chords: [c('Iadd9', '1P', 'add9', 8), c('II', '2M', 'maj', 8)] },
];

export const progressionById = (id: string): ProgressionDef => {
  const p = PROGRESSIONS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown progression ${id}`);
  return p;
};

export interface RealizedChord {
  numeral: string;
  root: string;
  symbol: string;
  notes: string[]; // pitch classes, root first
  /** Chord tones spelled in close position with octaves, root in octave 3 */
  spelled: string[];
  bass: number; // midi
  beats: number;
  startBeat: number;
  quality: string;
}

export function realize(def: ProgressionDef, key: string): RealizedChord[] {
  let start = 0;
  return def.chords.map((pc) => {
    const root = pitchClass(transpose(key, pc.interval));
    const ct = chordById(pc.quality);
    const spelled = ct.intervals.filter((iv) => iv !== '8P').map((iv) => transpose(`${root}3`, iv));
    const notes = spelled.map(pitchClass);
    const inv = pc.inversion ?? 0;
    const bassPc = notes[Math.min(inv, notes.length - 1)];
    let bass = midiOf(`${bassPc}2`);
    if (bass < 36) bass += 12; // keep the bass between C2 and B2
    const symbol = inv > 0 ? `${chordSymbol(root, pc.quality)}/${pretty(bassPc)}` : chordSymbol(root, pc.quality);
    const out: RealizedChord = { numeral: pc.numeral, root, symbol, notes, spelled, bass, beats: pc.beats, startBeat: start, quality: pc.quality };
    start += pc.beats;
    return out;
  });
}

export const totalBeats = (chords: RealizedChord[]): number => chords.reduce((s, ch) => s + ch.beats, 0);

const LOW = 52; // E3
const HIGH = 79; // G5

/** Right-hand tones for a chord: up to four distinct tones; with five, the 5th is dropped. */
function upperTones(ch: RealizedChord): number[] {
  let ms = ch.spelled.map(midiOf);
  if (ms.length > 4) {
    const fifth = ms.findIndex((m) => (m - ms[0]) % 12 === 7);
    ms = fifth > 0 ? ms.filter((_, i) => i !== fifth) : ms.slice(0, 4);
  }
  return ms.map((m) => ((m % 12) + 12) % 12);
}

function candidates(pcs: number[]): number[][] {
  const out: number[][] = [];
  for (let rot = 0; rot < pcs.length; rot++) {
    const order = [...pcs.slice(rot), ...pcs.slice(0, rot)];
    for (let base = 48; base <= 72; base++) {
      if (base % 12 !== order[0]) continue;
      const v = [base];
      for (let i = 1; i < order.length; i++) {
        let n = v[i - 1] + 1;
        while (n % 12 !== order[i]) n++;
        v.push(n);
      }
      if (v[0] >= LOW && v[v.length - 1] <= HIGH) out.push(v);
    }
  }
  return out;
}

function movement(a: number[], b: number[]): number {
  return b.reduce((s, n) => s + Math.min(...a.map((m) => Math.abs(m - n))), 0)
    + a.reduce((s, n) => s + Math.min(...b.map((m) => Math.abs(m - n))), 0);
}

/**
 * Right-hand voicings that move as little as possible from chord to chord.
 * The first chord is placed nearest middle C–E (midi 62).
 */
export function voiceLead(chords: RealizedChord[]): number[][] {
  const out: number[][] = [];
  for (const ch of chords) {
    const cands = candidates(upperTones(ch));
    if (!cands.length) throw new Error(`No voicing found for ${ch.symbol}`);
    const prev = out[out.length - 1];
    const score = (v: number[]) =>
      prev ? movement(prev, v) : Math.abs(v.reduce((s, n) => s + n, 0) / v.length - 64);
    out.push(cands.reduce((best, v) => (score(v) < score(best) ? v : best)));
  }
  return out;
}

/** Root-position right-hand voicings (no voice leading), for comparison. */
export function rootPosition(chords: RealizedChord[]): number[][] {
  return chords.map((ch) => {
    const pcs = upperTones(ch);
    const v = candidates(pcs).find((x) => x[0] % 12 === pcs[0]);
    return v ?? candidates(pcs)[0];
  });
}
