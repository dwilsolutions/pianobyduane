import { Interval, Note } from 'tonal';

/** Keys offered for major-mode material, spelled the way they are normally written. */
export const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
/** Keys offered for minor-mode material (C# and G# minor rather than Db and Ab minor). */
export const MINOR_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'] as const;

export type Mode = 'major' | 'minor';

export function keysFor(mode: Mode): readonly string[] {
  return mode === 'minor' ? MINOR_KEYS : MAJOR_KEYS;
}

/** Display form: b → ♭, # → ♯ (only accidentals; note letters are upper case). */
export function pretty(s: string): string {
  return s.replace(/##/g, '𝄪').replace(/#/g, '♯').replace(/bb/g, '𝄫').replace(/b/g, '♭');
}

/** Replace a double accidental with its enharmonic; keeps the octave when one is present. */
export function simplifyDouble(n: string): string {
  return /bb|##/.test(Note.pitchClass(n)) ? Note.enharmonic(n) : n;
}

/** Transpose a note (with or without octave) by a tonal interval string, avoiding double accidentals. */
export function transpose(note: string, interval: string): string {
  return simplifyDouble(Note.transpose(note, interval));
}

export function midiOf(note: string): number {
  const m = Note.midi(note);
  if (m === null || m === undefined) throw new Error(`Not a pitched note: ${note}`);
  return m;
}

export function pitchClass(note: string): string {
  return Note.pitchClass(note);
}

/** Degree label relative to the major scale: 3m → ♭3, 4A → ♯4, 9M → 9. */
export function degreeLabel(interval: string): string {
  const i = Interval.get(interval);
  if (i.empty) throw new Error(`Bad interval ${interval}`);
  const q = i.q;
  const prefix = q === 'm' || q === 'd' ? '♭' : q === 'A' ? '♯' : q === 'dd' ? '𝄫' : '';
  // a diminished 7th is written 𝄫7; a diminished 5th is ♭5
  if (q === 'd' && (i.num === 4 || i.num === 1 || i.num === 8)) return `♭${i.num}`;
  return `${prefix}${i.num}`;
}

/** Map midi number → display label for the keyboard, given spelled notes with octaves. */
export function labelMap(notesWithOctave: string[]): Record<number, string> {
  const out: Record<number, string> = {};
  for (const n of notesWithOctave) out[midiOf(n)] = pretty(pitchClass(n));
  return out;
}
