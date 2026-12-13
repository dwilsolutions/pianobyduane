/**
 * Chord charts: parsing, chord symbols, transposition and bar layouts.
 *
 * Chart text format (one line per line of the song):
 *   # Verse 1                         section heading
 *   A[G]mazing [G7]grace, how [C]sweet chords in brackets, placed before the syllable they fall on
 *   | C | G | Am | F |                 bar line (chords only), shown as a grid
 *   anything else                     lyrics or notes without chords
 *
 * Bar layout (optional, used by the backing band): bar lines such as
 *   | G | G | G7 | C |   or   | C . G . |   ('.' continues the previous chord, '%' repeats the previous bar)
 * If no bar layout is given, the band takes the chart's bar lines, or else gives each chord one bar.
 */
import { Interval, Note } from 'tonal';
import { MAJOR_KEYS, MINOR_KEYS, pretty, simplifyDouble } from '@/theory/notes';

// ───────────── Chord symbols ─────────────

export interface ChordSymbol {
  root: string; // e.g. 'Bb'
  suffix: string; // e.g. 'm7'
  bass?: string; // slash bass, e.g. 'D'
}

const ascii = (s: string) => s.replace(/♯/g, '#').replace(/♭/g, 'b');

export function parseChord(text: string): ChordSymbol | null {
  const m = ascii(text.trim()).match(/^([A-G])([#b]?)([^/\s]*)(?:\/([A-G][#b]?))?$/);
  if (!m) return null;
  return { root: m[1] + m[2], suffix: m[3], bass: m[4] };
}

export const formatChord = (c: ChordSymbol) => pretty(c.root + c.suffix) + (c.bass ? `/${pretty(c.bass)}` : '');

/** Intervals above the root for a chord suffix; unknown suffixes fall back to a major or minor triad. */
export function suffixIntervals(suffix: string): string[] {
  const s = suffix.replace(/^maj$/, '').replace('Δ7', 'maj7').replace('Δ', 'maj7').replace('M7', 'maj7').replace('min', 'm').replace(/^-/, 'm').replace('ø7', 'm7b5').replace('ø', 'm7b5').replace('°7', 'dim7').replace('°', 'dim').replace('+', 'aug');
  const MAP: Record<string, string[]> = {
    '': ['1P', '3M', '5P'], m: ['1P', '3m', '5P'], '5': ['1P', '5P'],
    '6': ['1P', '3M', '5P', '6M'], m6: ['1P', '3m', '5P', '6M'],
    '7': ['1P', '3M', '5P', '7m'], maj7: ['1P', '3M', '5P', '7M'], m7: ['1P', '3m', '5P', '7m'], mmaj7: ['1P', '3m', '5P', '7M'],
    '9': ['1P', '3M', '7m', '9M'], maj9: ['1P', '3M', '7M', '9M'], m9: ['1P', '3m', '7m', '9M'],
    '11': ['1P', '5P', '7m', '9M', '11P'], m11: ['1P', '3m', '7m', '11P'], '13': ['1P', '3M', '7m', '13M'],
    add9: ['1P', '3M', '5P', '9M'], add2: ['1P', '2M', '3M', '5P'], madd9: ['1P', '3m', '5P', '9M'],
    sus: ['1P', '4P', '5P'], sus4: ['1P', '4P', '5P'], sus2: ['1P', '2M', '5P'], '7sus4': ['1P', '4P', '5P', '7m'], '7sus': ['1P', '4P', '5P', '7m'],
    dim: ['1P', '3m', '5d'], dim7: ['1P', '3m', '5d', '7d'], m7b5: ['1P', '3m', '5d', '7m'], aug: ['1P', '3M', '5A'],
    '7b9': ['1P', '3M', '7m', '9m'], '7#9': ['1P', '3M', '7m', '9A'], '7alt': ['1P', '3M', '7m', '9A', '13m'],
  };
  if (MAP[s]) return MAP[s];
  return s.startsWith('m') && !s.startsWith('maj') ? MAP.m : MAP[''];
}

// ───────────── Keys and transposition ─────────────

export interface SongKey { tonic: string; minor: boolean }

export const parseKey = (k: string): SongKey => {
  const a = ascii(k.trim());
  return a.endsWith('m') ? { tonic: a.slice(0, -1), minor: true } : { tonic: a, minor: false };
};
export const formatKey = (k: SongKey) => pretty(k.tonic) + (k.minor ? 'm' : '');

/** The key a number of semitones away, spelled the usual way for its mode. */
export function shiftKey(k: SongKey, semitones: number): SongKey {
  const list = k.minor ? MINOR_KEYS : MAJOR_KEYS;
  const chroma = Note.chroma(k.tonic) ?? 0;
  const target = (((chroma + semitones) % 12) + 12) % 12;
  return { tonic: list.find((t) => Note.chroma(t) === target)!, minor: k.minor };
}

function transposeNote(note: string, interval: string): string {
  return simplifyDouble(Note.transpose(note, interval));
}

export function transposeChord(text: string, from: SongKey, to: SongKey): string {
  const c = parseChord(text);
  if (!c) return text;
  const iv = Interval.distance(from.tonic, to.tonic);
  return formatChord({ root: transposeNote(c.root, iv), suffix: c.suffix, bass: c.bass ? transposeNote(c.bass, iv) : undefined });
}

// ───────────── Chart parsing ─────────────

export type ChartLine =
  | { kind: 'section'; text: string }
  | { kind: 'lyrics'; segments: { chord: string; text: string }[] }
  | { kind: 'bars'; bars: string[][] }
  | { kind: 'text'; text: string }
  | { kind: 'blank' };

export function parseChart(chart: string, from?: SongKey, to?: SongKey): ChartLine[] {
  const tr = (c: string) => (from && to ? transposeChord(c, from, to) : (parseChord(c) ? formatChord(parseChord(c)!) : c));
  return chart.replace(/\r/g, '').split('\n').map((raw): ChartLine => {
    const line = raw.trimEnd();
    if (!line.trim()) return { kind: 'blank' };
    if (line.trim().startsWith('#')) return { kind: 'section', text: line.trim().replace(/^#+\s*/, '') };
    if (line.trim().startsWith('|')) return { kind: 'bars', bars: splitBars(line).map((b) => b.map((t) => (t === '.' || t === '%' || t === '/' ? t : tr(t)))) };
    if (line.includes('[')) {
      const segments: { chord: string; text: string }[] = [];
      const first = line.indexOf('[');
      if (first > 0) segments.push({ chord: '', text: line.slice(0, first) });
      const re = /\[([^\]]*)\]([^[]*)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(line))) segments.push({ chord: tr(m[1].trim()), text: m[2] });
      return { kind: 'lyrics', segments };
    }
    return { kind: 'text', text: line };
  });
}

function splitBars(line: string): string[][] {
  return line.split('|').map((b) => b.trim()).filter((b) => b.length).map((b) => b.split(/\s+/));
}

/** Every distinct chord in a chart, in order of first appearance. */
export function chartChords(chart: string, from?: SongKey, to?: SongKey): string[] {
  const out: string[] = [];
  for (const l of parseChart(chart, from, to)) {
    const chords = l.kind === 'lyrics' ? l.segments.map((s) => s.chord) : l.kind === 'bars' ? l.bars.flat() : [];
    for (const c of chords) if (c && parseChord(c) && !out.includes(c)) out.push(c);
  }
  return out;
}

// ───────────── Bars for the backing band ─────────────

export interface TimedChord { chord: string; startBeat: number; beats: number; bar: number }

/**
 * Turn a bar layout into timed chords. Source order: explicit bar layout, the chart's bar lines,
 * then one bar per chord in the chart's lyric lines.
 */
/**
 * How many beats each token of a bar gets. Even splits stay even; otherwise every token gets one beat
 * and the last takes the rest (3 chords in 4/4 → 1 + 1 + 2), so the rhythm can be written down.
 */
export function slotBeats(tokens: number, beatsPerBar: number): number[] {
  if (tokens <= 0) return [];
  if (beatsPerBar % tokens === 0 || tokens > beatsPerBar) return Array(tokens).fill(beatsPerBar / tokens);
  return [...Array(tokens - 1).fill(1), beatsPerBar - (tokens - 1)];
}

export function songTimeline(chart: string, bars: string, beatsPerBar: number, from?: SongKey, to?: SongKey): TimedChord[] {
  const tr = (c: string) => (from && to ? transposeChord(c, from, to) : c);
  let barList: string[][] = [];
  const explicit = bars.split('\n').filter((l) => l.trim().startsWith('|'));
  if (explicit.length) barList = explicit.flatMap(splitBars);
  else {
    const fromChart = chart.split('\n').filter((l) => l.trim().startsWith('|'));
    if (fromChart.length) barList = fromChart.flatMap(splitBars);
    else barList = chartChords(chart).map((c) => [c]);
  }

  const out: TimedChord[] = [];
  let beat = 0;
  let prevBar: string[] | null = null;
  barList.forEach((tokens, i) => {
    const bar = tokens.length === 1 && tokens[0] === '%' && prevBar ? prevBar : tokens;
    prevBar = bar;
    const slots = slotBeats(bar.length, beatsPerBar);
    let offset = 0;
    bar.forEach((t, j) => {
      const len = slots[j];
      const at = offset;
      offset += len;
      const isContinue = t === '.' || t === '/';
      if (isContinue && out.length) { out[out.length - 1].beats += len; return; }
      if (!parseChord(t)) return;
      out.push({ chord: tr(t), startBeat: beat + at, beats: len, bar: i });
    });
    beat += beatsPerBar;
  });
  return out;
}

export const barCount = (t: TimedChord[]) => (t.length ? t[t.length - 1].bar + 1 : 0);
