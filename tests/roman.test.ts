import { describe, expect, it } from 'vitest';
import { romanNumeral } from '@/theory/roman';
import { parseKey } from '@/songs/chart';

const r = (c: string, k: string) => romanNumeral(c, parseKey(k));

describe('roman numerals', () => {
  it('reads diatonic and borrowed chords in a major key', () => {
    expect(['C', 'G7', 'Am', 'F', 'Dm7', 'Em', 'Bdim', 'Bm7b5', 'Cmaj7'].map((c) => r(c, 'C'))).toEqual(['I', 'V7', 'vi', 'IV', 'ii7', 'iii', 'vii°', 'viiø7', 'Imaj7']);
    expect(['Bb', 'Fm', 'Eb', 'Ab', 'D7', 'E7', 'Db'].map((c) => r(c, 'C'))).toEqual(['♭VII', 'iv', '♭III', '♭VI', 'II7', 'III7', '♭II']);
  });
  it('handles extensions, sus and added notes', () => {
    expect(['G7sus4', 'Fadd9', 'C6', 'G9', 'Am9', 'C+', 'Bdim7'].map((c) => r(c, 'C'))).toEqual(['V7sus4', 'IVadd9', 'I6', 'V9', 'vi9', 'I+', 'vii°7']);
  });
  it('shows inversions and other bass notes', () => {
    expect(r('C/E', 'C')).toBe('I⁶');
    expect(r('C/G', 'C')).toBe('I⁶₄');
    expect(r('G7/B', 'C')).toBe('V⁶₅');
    expect(r('G7/F', 'C')).toBe('V⁴₂');
    expect(r('F/G', 'C')).toBe('IV/G');
  });
  it('reads minor keys against natural minor', () => {
    expect(['Am', 'E7', 'G', 'F', 'Dm', 'Bm7b5', 'C'].map((c) => r(c, 'Am'))).toEqual(['i', 'V7', 'VII', 'VI', 'iv', 'iiø7', 'III']);
  });
  it('analyses the Just the Two of Us loop in A-flat', () => {
    expect(['Dbmaj7', 'C7', 'Fm7', 'Ebm7', 'Ab7'].map((c) => r(c, 'Ab'))).toEqual(['IVmaj7', 'III7', 'vi7', 'v7', 'I7']);
  });
  it('names chromatic chords from their spelling', () => {
    expect(r('F#dim7', 'Bb')).toBe('♯v°7');
    expect(r('Gbmaj7', 'Bb')).toBe('♭VImaj7');
    expect(r('F#dim7', 'C')).toBe('♯iv°7');
    expect(r('Gb7', 'C')).toBe('♭V7');
    expect(r('G#dim7', 'Am')).toBe('♯vii°7');
    expect(r('C#m7b5', 'Am')).toBe('♯iiiø7');
  });
  it('returns null for things that are not chords', () => {
    expect(r('N.C.', 'C')).toBeNull();
  });
});
