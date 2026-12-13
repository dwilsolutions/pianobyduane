/** Roman-numeral analysis of chord symbols against a song key. */
import { Note } from 'tonal';
import { parseChord, suffixIntervals, type SongKey } from '@/songs/chart';

const MAJOR_DEG: Record<number, string> = { 0: 'I', 1: '♭II', 2: 'II', 3: '♭III', 4: 'III', 5: 'IV', 6: '♯IV', 7: 'V', 8: '♭VI', 9: 'VI', 10: '♭VII', 11: 'VII' };
// Minor keys are numbered against natural minor (III = relative major, VII = subtonic).
const MINOR_DEG: Record<number, string> = { 0: 'I', 1: '♭II', 2: 'II', 3: 'III', 4: '♯III', 5: 'IV', 6: '♭V', 7: 'V', 8: 'VI', 9: '♯VI', 10: 'VII', 11: '♯VII' };

const chroma = (n: string) => Note.chroma(n.replace('♯', '#').replace('♭', 'b')) ?? 0;

/** Quality mark shown after the numeral, e.g. maj7, 7, °, ø7, sus4. */
function qualityMark(suffix: string): { lower: boolean; mark: string } {
  const iv = suffixIntervals(suffix);
  const minor3 = iv.includes('3m');
  const dim5 = iv.includes('5d');
  if (dim5 && iv.includes('7d')) return { lower: true, mark: '°7' };
  if (dim5 && iv.includes('7m')) return { lower: true, mark: 'ø7' };
  if (dim5 && minor3) return { lower: true, mark: '°' };
  if (iv.includes('5A')) return { lower: false, mark: '+' + suffix.replace(/^(aug|\+)/, '') };
  const s = suffix.replace(/^(min|-)/, 'm');
  if (minor3) return { lower: true, mark: s.replace(/^m(?!aj)/, '') };
  return { lower: false, mark: s.replace(/^maj$/, '') };
}

/** Inversion figure when the bass is a chord tone; otherwise "/" + the bass note. */
function inversion(rootChroma: number, intervals: string[], bass: string): string {
  const d = (chroma(bass) - rootChroma + 12) % 12;
  const seventh = intervals.some((i) => i.startsWith('7'));
  const third = intervals.find((i) => i.startsWith('3'));
  const fifth = intervals.find((i) => i.startsWith('5'));
  const sev = intervals.find((i) => i.startsWith('7'));
  const semi = (iv?: string) => (iv ? (Note.midi(Note.transpose('C4', iv))! - 60) % 12 : -1);
  if (d === semi(third)) return seventh ? '⁶₅' : '⁶';
  if (d === semi(fifth)) return seventh ? '⁴₃' : '⁶₄';
  if (d === semi(sev)) return '⁴₂';
  return `/${bass.replace('#', '♯').replace(/([A-G])b/, '$1♭')}`;
}

export function romanNumeral(symbol: string, key: SongKey): string | null {
  const c = parseChord(symbol);
  if (!c) return null;
  const rootC = chroma(c.root);
  const deg = ((rootC - chroma(key.tonic)) % 12 + 12) % 12;
  const base = (key.minor ? MINOR_DEG : MAJOR_DEG)[deg];
  const { lower, mark } = qualityMark(c.suffix);
  const numeral = lower ? base.replace(/[IVX]+/, (m) => m.toLowerCase()) : base;
  const inv = c.bass ? inversion(rootC, suffixIntervals(c.suffix), c.bass) : '';
  // Figured inversions of seventh chords replace the "7" (V⁶₅, not V7⁶₅).
  const shown = inv && !inv.startsWith('/') && /[⁴⁶]/.test(inv) && /[₅₃₂]/.test(inv) ? mark.replace(/7$/, '') : mark;
  return numeral + shown + inv;
}
