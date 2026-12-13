/** Sections, bars and the AI chart draft. */
import { z } from 'zod';
import { formatChord, parseChord } from './chart';

export interface Bar { tokens: string[]; repeat: boolean }

/** "| C . G . | % | Am |" → bars; "%" copies the previous bar. */
export function parseBars(text: string): Bar[] {
  const out: Bar[] = [];
  for (const raw of text.split(/\||\n/)) {
    const t = raw.trim();
    if (!t) continue;
    const tokens = t.split(/\s+/);
    if (tokens.length === 1 && tokens[0] === '%' && out.length) out.push({ tokens: out[out.length - 1].tokens, repeat: true });
    else out.push({ tokens, repeat: false });
  }
  return out;
}

export const formatBars = (bars: string[][]) => (bars.length ? `| ${bars.map((b) => b.join(' ')).join(' | ')} |` : '');

/** Chords in a bar, with "." (hold) and "/" shown as held beats. */
export const isHold = (t: string) => t === '.' || t === '/';

/** Tokens that are neither chords nor holds (e.g. typos). */
export function badTokens(text: string): string[] {
  return parseBars(text).flatMap((b) => (b.repeat ? [] : b.tokens)).filter((t) => !isHold(t) && t !== '%' && t !== 'N.C.' && !parseChord(t));
}

// ───────────── Draft from the chart service ─────────────

export const draftSchema = z.object({
  found: z.boolean(),
  key: z.string().default('C'),
  bpm: z.number().default(90),
  beats_per_bar: z.number().default(4),
  sections: z.array(z.object({
    name: z.string(),
    bars: z.array(z.string()),
    unsure_bars: z.array(z.number()).default([]),
  })).default([]),
  form: z.array(z.string()).default([]),
  note: z.string().default(''),
});
export type RawDraft = z.infer<typeof draftSchema>;

export interface DraftSection { name: string; bars: string; unsure: number[] }
export interface Draft {
  found: boolean;
  songKey: string;
  bpm: number;
  beatsPerBar: 2 | 3 | 4 | 6;
  sections: DraftSection[];
  /** Section indexes in play order. */
  form: number[];
  note: string;
}

const KEY = /^[A-G][#b]?m?$/;
const asciiAcc = (s: string) => s.replace(/♯/g, '#').replace(/♭/g, 'b');

/** Make a draft safe to save: valid key, tempo and time; tidy chord symbols; mark bars with anything unreadable as unsure. */
export function normalizeDraft(input: unknown): Draft {
  const d = draftSchema.parse(input);
  let songKey = asciiAcc(d.key.trim()).replace(/\s*(major|maj)$/i, '').replace(/\s*(minor|min)$/i, 'm');
  if (!KEY.test(songKey)) songKey = 'C';
  const bpm = Math.round(Math.min(260, Math.max(30, d.bpm || 90)));
  const beatsPerBar = ([2, 3, 4, 6] as const).find((b) => b === d.beats_per_bar) ?? 4;
  const seen = new Map<string, number>();
  const sections: DraftSection[] = [];
  for (const s of d.sections) {
    const name = s.name.trim().slice(0, 60) || `Section ${sections.length + 1}`;
    let unique = name;
    for (let n = 2; seen.has(unique.toLowerCase()); n++) unique = `${name} ${n}`;
    const unsure = new Set(s.unsure_bars.filter((n) => Number.isInteger(n) && n >= 1 && n <= s.bars.length));
    const bars = s.bars.map((bar, i) => {
      const tokens = asciiAcc(bar).replace(/\|/g, ' ').trim().split(/\s+/).filter(Boolean).map((t) => {
        if (isHold(t) || t === '%' || /^n\.?c\.?$/i.test(t)) return isHold(t) || t === '%' ? t : 'N.C.';
        const c = parseChord(t);
        if (!c) { unsure.add(i + 1); return null; }
        return asciiAcc(formatChord(c));
      }).filter((t): t is string => t !== null);
      if (!tokens.length) { unsure.add(i + 1); return ['%']; }
      return tokens;
    });
    if (!bars.length) continue;
    seen.set(unique.toLowerCase(), sections.length);
    sections.push({ name: unique, bars: formatBars(bars), unsure: [...unsure].sort((a, b) => a - b) });
  }
  const byName = (n: string) => {
    const k = n.trim().toLowerCase();
    if (seen.has(k)) return seen.get(k)!;
    const i = sections.findIndex((s) => s.name.toLowerCase().startsWith(k) || k.startsWith(s.name.toLowerCase()));
    return i === -1 ? undefined : i;
  };
  let form = d.form.map(byName).filter((i): i is number => i !== undefined);
  if (!form.length) form = sections.map((_, i) => i);
  return { found: d.found && sections.length > 0, songKey, bpm, beatsPerBar, sections, form, note: d.note.slice(0, 500) };
}

// ───────────── Reading the streamed draft ─────────────

/**
 * Feeds Server-Sent Events text from the Messages API and collects the tool input JSON.
 * onProgress receives the section names seen so far.
 */
export function createDraftStream(onProgress?: (sections: string[], chars: number) => void) {
  let buffer = '';
  let json = '';
  let error: string | null = null;
  let done = false;
  const handle = (data: string) => {
    let ev: { type?: string; delta?: { type?: string; partial_json?: string }; error?: { message?: string } };
    try { ev = JSON.parse(data); } catch { return; }
    if (ev.type === 'content_block_delta' && ev.delta?.type === 'input_json_delta') {
      json += ev.delta.partial_json ?? '';
      onProgress?.([...json.matchAll(/"name"\s*:\s*"([^"]{1,60})"/g)].map((m) => m[1]), json.length);
    } else if (ev.type === 'message_stop') done = true;
    else if (ev.type === 'error') error = ev.error?.message ?? 'The chart service failed.';
  };
  return {
    push(chunk: string) {
      buffer += chunk;
      let i: number;
      while ((i = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
        if (data) handle(data);
      }
    },
    result(): unknown {
      if (error) throw new Error(error);
      if (!json) throw new Error(done ? 'The chart service returned nothing.' : 'The connection ended early. Try again.');
      try { return JSON.parse(json); } catch { throw new Error('The draft was cut off. Try again.'); }
    },
  };
}
