import { degreeLabel, midiOf, pitchClass, transpose, type Mode } from './notes';

export interface ScaleDef {
  id: string;
  name: string;
  intervals: string[];
  /** Determines which spelling of the root is offered (C♯ vs D♭). */
  family: Mode;
  description: string;
  applications: string;
}

export const SCALES: ScaleDef[] = [
  { id: 'major', name: 'Major (Ionian)', family: 'major', intervals: ['1P', '2M', '3M', '4P', '5P', '6M', '7M'],
    description: 'The reference scale for Western harmony; every other formula is described against it.',
    applications: 'Melodies and fills in pop, country, gospel and classical; the parent scale for diatonic progressions.' },
  { id: 'natural-minor', name: 'Natural minor (Aeolian)', family: 'minor', intervals: ['1P', '2M', '3m', '4P', '5P', '6m', '7m'],
    description: 'Lowered 3rd, 6th and 7th. The ♭6 gives the darker, cinematic colour.',
    applications: 'Pop ballads, rock, film scoring; the source of i–♭VI–♭III–♭VII progressions.' },
  { id: 'harmonic-minor', name: 'Harmonic minor', family: 'minor', intervals: ['1P', '2M', '3m', '4P', '5P', '6m', '7M'],
    description: 'Natural minor with a raised 7th, creating a leading tone and a major V chord.',
    applications: 'Classical minor-key cadences, Baroque counterpoint, and V7 in minor ii–V–i.' },
  { id: 'melodic-minor', name: 'Melodic minor (jazz)', family: 'minor', intervals: ['1P', '2M', '3m', '4P', '5P', '6M', '7M'],
    description: 'Minor 3rd with a major 6th and 7th. In jazz it is used both ascending and descending.',
    applications: 'Minor-major 7 chords, and the parent of the altered and Lydian dominant sounds.' },
  { id: 'major-pentatonic', name: 'Major pentatonic', family: 'major', intervals: ['1P', '2M', '3M', '5P', '6M'],
    description: 'Five notes, no half steps, so every note sits comfortably over the I chord.',
    applications: 'Pop hooks, country licks, gospel runs and reggae melodies.' },
  { id: 'minor-pentatonic', name: 'Minor pentatonic', family: 'minor', intervals: ['1P', '3m', '4P', '5P', '7m'],
    description: 'The core of blues, rock and funk soloing; relative of the major pentatonic.',
    applications: 'Rock riffs, funk lines, blues solos over all three chords of a 12-bar.' },
  { id: 'minor-blues', name: 'Minor blues', family: 'minor', intervals: ['1P', '3m', '4P', '4A', '5P', '7m'],
    description: 'Minor pentatonic plus the ♯4/♭5 "blue note". Spelled here with ♯4 so the passing tone reads as a chromatic step.',
    applications: 'Blues and boogie fills, rock solos, funk lines and gospel shout licks.' },
  { id: 'major-blues', name: 'Major blues', family: 'major', intervals: ['1P', '2M', '3m', '3M', '5P', '6M'],
    description: 'Major pentatonic plus the ♭3, which is usually played as a grace note into the major 3rd.',
    applications: 'Country walk-ups, honky-tonk runs, sweeter blues and gospel phrases.' },
  { id: 'dorian', name: 'Dorian', family: 'minor', intervals: ['1P', '2M', '3m', '4P', '5P', '6M', '7m'],
    description: 'Natural minor with a raised 6th; the major 6th gives a brighter, soulful minor.',
    applications: 'Minor vamps in funk, neo-soul, modal jazz and Latin montunos (i7–IV7).' },
  { id: 'mixolydian', name: 'Mixolydian', family: 'major', intervals: ['1P', '2M', '3M', '4P', '5P', '6M', '7m'],
    description: 'Major with a lowered 7th; the scale of the dominant 7th chord.',
    applications: 'Rock I–♭VII–IV, funk dominant vamps, gospel and country fills.' },
  { id: 'lydian', name: 'Lydian', family: 'major', intervals: ['1P', '2M', '3M', '4A', '5P', '6M', '7M'],
    description: 'Major with a raised 4th; bright and floating.',
    applications: 'Film and new-age textures, maj7♯11 colours in jazz, I–II ostinatos.' },
  { id: 'chromatic', name: 'Chromatic', family: 'major', intervals: ['1P', '2m', '2M', '3m', '3M', '4P', '4A', '5P', '6m', '6M', '7m', '7M'],
    description: 'All twelve semitones. Written here with ♭ for lowered degrees and ♯4.',
    applications: 'Classical technique and passage work; chromatic approach notes in every style.' },
];

export const scaleById = (id: string): ScaleDef => {
  const s = SCALES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown scale ${id}`);
  return s;
};

export interface BuiltScale {
  def: ScaleDef;
  root: string;
  /** Pitch classes, e.g. ['D','E','F','G','A','B','C'] */
  notes: string[];
  /** Ascending notes with octaves, root to root an octave higher */
  ascending: string[];
  ascendingMidi: number[];
  formula: string[];
}

export function buildScale(root: string, id: string, octave = 4): BuiltScale {
  const def = scaleById(id);
  const start = `${root}${octave}`;
  const ascending = [...def.intervals.map((iv) => transpose(start, iv)), transpose(start, '8P')];
  return {
    def,
    root,
    notes: ascending.slice(0, -1).map(pitchClass),
    ascending,
    ascendingMidi: ascending.map(midiOf),
    formula: def.intervals.map(degreeLabel),
  };
}
