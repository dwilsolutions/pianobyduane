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

export interface DraftProgress {
  /** Section names seen so far in the chart. */
  sections: string[];
  /** Characters of chart received. */
  chars: number;
  /** Web searches made so far (their queries). */
  searches: string[];
  /** Pages returned by those searches. */
  pages: number;
}

/**
 * Feeds Server-Sent Events text from the Messages API. Collects the chord_chart tool input,
 * ignoring other blocks (web searches, their results, text), and reports progress.
 */
export function createDraftStream(onProgress?: (p: DraftProgress) => void) {
  let buffer = '';
  let json = '';
  let error: string | null = null;
  let done = false;
  const blocks = new Map<number, { type: string; name?: string; input: string }>();
  const progress: DraftProgress = { sections: [], chars: 0, searches: [], pages: 0 };
  const report = () => onProgress?.({ ...progress, sections: [...progress.sections], searches: [...progress.searches] });

  const handle = (data: string) => {
    let ev: {
      type?: string; index?: number;
      content_block?: { type?: string; name?: string; content?: unknown };
      delta?: { type?: string; partial_json?: string };
      error?: { message?: string };
    };
    try { ev = JSON.parse(data); } catch { return; }
    if (ev.type === 'content_block_start' && ev.index !== undefined && ev.content_block) {
      blocks.set(ev.index, { type: ev.content_block.type ?? '', name: ev.content_block.name, input: '' });
      if (ev.content_block.type === 'web_search_tool_result' && Array.isArray(ev.content_block.content)) {
        progress.pages += ev.content_block.content.length;
        report();
      }
    } else if (ev.type === 'content_block_delta' && ev.delta?.type === 'input_json_delta') {
      const block = ev.index !== undefined ? blocks.get(ev.index) : undefined;
      const part = ev.delta.partial_json ?? '';
      if (!block || (block.type === 'tool_use' && block.name === 'chord_chart')) {
        json += part;
        progress.sections = [...json.matchAll(/"name"\s*:\s*"([^"]{1,60})"/g)].map((m) => m[1]);
        progress.chars = json.length;
        report();
      } else if (block.type === 'server_tool_use') {
        block.input += part;
      }
    } else if (ev.type === 'content_block_stop' && ev.index !== undefined) {
      const block = blocks.get(ev.index);
      if (block?.type === 'server_tool_use') {
        try { const q = (JSON.parse(block.input) as { query?: string }).query; if (q) { progress.searches.push(q); report(); } } catch { /* partial */ }
      }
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
    /** The chart, or { found: false } when the reply ended without one (e.g. after searching). */
    result(): unknown {
      if (error) throw new Error(error);
      if (!json) {
        if (done) return { found: false, sections: [] };
        throw new Error('The connection ended early. Try again.');
      }
      try { return JSON.parse(json); } catch { throw new Error('The draft was cut off. Try again.'); }
    },
  };
}
