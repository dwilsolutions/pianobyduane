import { degreeLabel, midiOf, pitchClass, pretty, transpose } from './notes';

export interface ChordDef {
  id: string;
  name: string;
  /** Suffix appended to the root in chord symbols, written with b/# (pretty() converts). */
  suffix: string;
  intervals: string[];
  function: string;
  /** Optional jazz/R&B rootless voicings (A and B forms), as intervals above the root. */
  rootless?: { a: string[]; b: string[] };
}

export const CHORDS: ChordDef[] = [
  { id: 'maj', name: 'Major triad', suffix: '', intervals: ['1P', '3M', '5P'],
    function: 'Stable tonic, subdominant or dominant sound; the basic unit of pop, rock and folk harmony.' },
  { id: 'min', name: 'Minor triad', suffix: 'm', intervals: ['1P', '3m', '5P'],
    function: 'ii, iii and vi in major keys; tonic in minor keys.' },
  { id: 'power5', name: 'Power chord / open fifth', suffix: '5', intervals: ['1P', '5P', '8P'],
    function: 'No third, so neither major nor minor: driving rock textures and open cinematic pads.' },
  { id: 'sus2', name: 'Suspended 2nd', suffix: 'sus2', intervals: ['1P', '2M', '5P'],
    function: 'Replaces the 3rd with the 2nd; open, unresolved colour common in pop and film.' },
  { id: 'sus4', name: 'Suspended 4th', suffix: 'sus4', intervals: ['1P', '4P', '5P'],
    function: 'Tension that traditionally resolves 4→3; used as a colour in pop, rock and gospel.' },
  { id: 'add9', name: 'Add 9', suffix: 'add9', intervals: ['1P', '3M', '5P', '9M'],
    function: 'A major triad with the 9th added and no 7th; the signature pop-ballad and film sound.' },
  { id: 'maj6', name: 'Major 6th', suffix: '6', intervals: ['1P', '3M', '5P', '6M'],
    function: 'A tonic colour in swing, country and boogie piano; the 6th often alternates with the 5th.' },
  { id: 'dom7', name: 'Dominant 7th', suffix: '7', intervals: ['1P', '3M', '5P', '7m'],
    function: 'V7 resolves to I. In blues, every chord of the form can be a dominant 7th.' },
  { id: 'dom9', name: 'Dominant 9th', suffix: '9', intervals: ['1P', '3M', '5P', '7m', '9M'],
    function: 'Richer dominant used in blues, funk and soul vamps.',
    rootless: { a: ['3M', '6M', '7m', '9M'], b: ['7m', '9M', '10M', '13M'] } },
  { id: 'dom11', name: 'Dominant 11 (9sus4)', suffix: '11', intervals: ['1P', '5P', '7m', '9M', '11P'],
    function: 'Played without the 3rd, often as a major triad over the root a step below (B♭/C). Soft dominant in R&B and gospel.' },
  { id: 'dom13', name: 'Dominant 13th', suffix: '13', intervals: ['1P', '3M', '7m', '9M', '13M'],
    function: 'The 5th is usually omitted. A full, bright dominant in gospel, jazz and funk.',
    rootless: { a: ['3M', '6M', '7m', '9M'], b: ['7m', '9M', '10M', '13M'] } },
  { id: 'maj7', name: 'Major 7th', suffix: 'maj7', intervals: ['1P', '3M', '5P', '7M'],
    function: 'Soft, settled tonic (Imaj7) or IVmaj7 in jazz, R&B, bossa nova and film.',
    rootless: { a: ['3M', '5P', '7M', '9M'], b: ['7M', '9M', '10M', '12P'] } },
  { id: 'min7', name: 'Minor 7th', suffix: 'm7', intervals: ['1P', '3m', '5P', '7m'],
    function: 'ii7 in ii–V–I, vi7 and iii7 in major keys, and i7 in Dorian vamps.',
    rootless: { a: ['3m', '5P', '7m', '9M'], b: ['7m', '9M', '10m', '12P'] } },
  { id: 'min9', name: 'Minor 9th', suffix: 'm9', intervals: ['1P', '3m', '5P', '7m', '9M'],
    function: 'The defining neo-soul minor colour; i9 vamps and ii9 in R&B.',
    rootless: { a: ['3m', '5P', '7m', '9M'], b: ['7m', '9M', '10m', '12P'] } },
  { id: 'min11', name: 'Minor 11th', suffix: 'm11', intervals: ['1P', '3m', '7m', '9M', '11P'],
    function: 'Stacked-fourths minor sound used in neo-soul and modal jazz.' },
  { id: 'dim', name: 'Diminished triad', suffix: 'dim', intervals: ['1P', '3m', '5d'],
    function: 'vii° in major keys; a dominant-function chord that leads to I.' },
  { id: 'half-dim', name: 'Half-diminished (m7♭5)', suffix: 'm7b5', intervals: ['1P', '3m', '5d', '7m'],
    function: 'iiø7 in minor ii–V–i; also vii in major keys.' },
  { id: 'dim7', name: 'Diminished 7th', suffix: 'dim7', intervals: ['1P', '3m', '5d', '7d'],
    function: 'Passing chord between diatonic chords (I–♯i°7–ii), and leading-tone vii°7 in classical harmony.' },
  { id: 'alt', name: 'Altered dominant', suffix: '7alt', intervals: ['1P', '3M', '7m', '9A', '13m'],
    function: 'V7 with ♯9 and ♭13: maximum tension before resolving to I or i in jazz and Latin jazz.',
    rootless: { a: ['3M', '7m', '9A', '13m'], b: ['7m', '9A', '10M', '13m'] } },
];

export const chordById = (id: string): ChordDef => {
  const c = CHORDS.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown chord type ${id}`);
  return c;
};

export function chordSymbol(root: string, id: string): string {
  return pretty(root + chordById(id).suffix);
}

export interface Voicing {
  name: string;
  description: string;
  notes: string[]; // with octave
  midi: number[];
}

export interface BuiltChord {
  def: ChordDef;
  root: string;
  symbol: string;
  notes: string[]; // pitch classes
  close: string[]; // root position, notes with octave
  formula: string[];
}

export function buildChord(root: string, id: string, octave = 3): BuiltChord {
  const def = chordById(id);
  const base = `${root}${octave}`;
  const close = def.intervals.map((iv) => transpose(base, iv));
  return {
    def,
    root,
    symbol: chordSymbol(root, id),
    notes: unique(close.map(pitchClass)),
    close,
    formula: def.intervals.map(degreeLabel),
  };
}

function unique<T>(xs: T[]): T[] {
  return xs.filter((x, i) => xs.indexOf(x) === i);
}

function octaveUp(n: string): string {
  return transpose(n, '8P');
}

/** Inversions of the close-position chord, labelled with slash notation. */
export function inversions(chord: BuiltChord): Voicing[] {
  const tones = chord.close.filter((n, i) => chord.close.findIndex((m) => pitchClass(m) === pitchClass(n)) === i);
  const out: Voicing[] = [];
  let current = [...tones];
  for (let k = 0; k < tones.length; k++) {
    const bass = pitchClass(current[0]);
    const label = k === 0 ? 'Root position' : `${ordinal(k)} inversion`;
    out.push({
      name: k === 0 ? `${label} (${chord.symbol})` : `${label} (${chord.symbol}/${pretty(bass)})`,
      description: k === 0 ? 'Root in the bass.' : `${pretty(bass)} in the bass.`,
      notes: current,
      midi: current.map(midiOf),
    });
    current = [...current.slice(1), octaveUp(current[0])];
  }
  return out;
}

function ordinal(k: number): string {
  return ['', '1st', '2nd', '3rd', '4th'][k] ?? `${k}th`;
}

/** Practical two-hand voicings beyond simple inversions. */
export function voicings(chord: BuiltChord): Voicing[] {
  const root2 = `${chord.root}2`;
  const root3 = `${chord.root}3`;
  const iv = chord.def.intervals;
  const v: Voicing[] = [];

  // Root in the left hand, the rest of the chord spread in the right hand.
  const upperIv = iv.filter((x) => x !== '1P' && x !== '8P');
  if (upperIv.length) {
    // With three or more upper tones, move the 5th to the left hand to thin the right hand.
    const fifthToLh = upperIv.includes('5P') && upperIv.length >= 3;
    const lh = fifthToLh ? [root2, transpose(root2, '5P')] : [root2];
    const rh = upperIv.filter((x) => !(fifthToLh && x === '5P')).map((x) => transpose(`${chord.root}4`, x));
    v.push(voice('Spread (LH root, RH upper)', 'Root (and 5th) low in the left hand; the colour tones in the right hand.', [...lh, ...rh]));
  }

  // Shells for seventh chords: root + 3rd + 7th.
  const third = iv.find((x) => x === '3M' || x === '3m');
  const seventh = iv.find((x) => x === '7m' || x === '7M' || x === '7d');
  if (third && seventh) {
    v.push(voice('Shell 1–3–7', 'The three tones that define the quality. The basis of jazz comping.', [root2, transpose(root3, third), transpose(root3, seventh)]));
    v.push(voice('Shell 1–7–3', 'The alternate shell; alternating the two keeps voice leading smooth.', [root2, transpose(root2, seventh), transpose(root3, third)]));
  }

  if (chord.def.rootless) {
    const r = chord.def.rootless;
    const anchor = `${chord.root}3`;
    v.push(voice('Rootless A (3 on the bottom)', 'Left-hand voicing for playing with a bassist; the bass supplies the root.', fit(r.a.map((x) => transpose(anchor, x)))));
    v.push(voice('Rootless B (7 on the bottom)', 'The alternate rootless form; pairs with A across a ii–V–I.', fit(r.b.map((x) => transpose(anchor, x)))));
  }
  return v;
}

function voice(name: string, description: string, notes: string[]): Voicing {
  return { name, description, notes, midi: notes.map(midiOf) };
}

/** Move a left-hand voicing into the comfortable C3–C5 band. */
function fit(notes: string[]): string[] {
  let ns = notes;
  while (midiOf(ns[0]) > 57) ns = ns.map((n) => transpose(n, '-8P'));
  while (midiOf(ns[0]) < 48) ns = ns.map((n) => transpose(n, '8P'));
  return ns;
}
