import { describe, expect, it } from 'vitest';
import { badTokens, createDraftStream, formatBars, normalizeDraft, parseBars } from '@/songs/sections';

describe('bars', () => {
  it('parses bars, holds and repeats', () => {
    const b = parseBars('| C . G . | % | Am |\n| F |');
    expect(b.map((x) => x.tokens.join(' '))).toEqual(['C . G .', 'C . G .', 'Am', 'F']);
    expect(b[1].repeat).toBe(true);
    expect(formatBars([['C'], ['G', 'Am']])).toBe('| C | G Am |');
    expect(badTokens('| C | Hm7 | G7 . | N.C. |')).toEqual(['Hm7']);
  });
});

describe('draft normalisation', () => {
  it('cleans keys, tempo, chords, names and form', () => {
    const d = normalizeDraft({
      found: true, key: 'F# minor', bpm: 400, beats_per_bar: 5,
      sections: [
        { name: 'Verse', bars: ['F#m', 'D', 'A', 'E7sus4 E7'], unsure_bars: [4, 9] },
        { name: 'Chorus', bars: ['D', 'Xyz', '', 'F♯m'], unsure_bars: [] },
        { name: 'Verse', bars: ['Bm'], unsure_bars: [] },
        { name: 'Empty', bars: [] },
      ],
      form: ['Verse', 'Chorus', 'Verse', 'Chorus', 'Outro'],
    });
    expect(d.songKey).toBe('F#m');
    expect(d.bpm).toBe(260);
    expect(d.beatsPerBar).toBe(4);
    expect(d.sections.map((s) => s.name)).toEqual(['Verse', 'Chorus', 'Verse 2']);
    expect(d.sections[0]).toEqual({ name: 'Verse', bars: '| F#m | D | A | E7sus4 E7 |', unsure: [4] });
    expect(d.sections[1].bars).toBe('| D | % | % | F#m |');
    expect(d.sections[1].unsure).toEqual([2, 3]);
    expect(d.form).toEqual([0, 1, 0, 1]);
  });
  it('treats an unknown song as not found and defaults the form', () => {
    expect(normalizeDraft({ found: false, sections: [] }).found).toBe(false);
    const d = normalizeDraft({ found: true, key: 'nonsense', sections: [{ name: 'A', bars: ['C'] }, { name: 'B', bars: ['G'] }] });
    expect(d.songKey).toBe('C');
    expect(d.form).toEqual([0, 1]);
  });
});

describe('streamed draft', () => {
  const ev = (o: object) => `event: x\ndata: ${JSON.stringify(o)}\n\n`;
  it('collects tool JSON across chunk boundaries and reports sections', () => {
    const seen: string[][] = [];
    const s = createDraftStream((p) => seen.push(p.sections));
    const full = ev({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{"found":true,"sections":[{"name":"Verse","bars":["C"]},' } })
      + ev({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{"name":"Chorus","bars":["G"]}]}' } })
      + ev({ type: 'message_stop' });
    for (let i = 0; i < full.length; i += 7) s.push(full.slice(i, i + 7));
    expect(s.result()).toEqual({ found: true, sections: [{ name: 'Verse', bars: ['C'] }, { name: 'Chorus', bars: ['G'] }] });
    expect(seen.at(-1)).toEqual(['Verse', 'Chorus']);
  });
  it('ignores web-search blocks, reports searches, and keeps only the chart', () => {
    const updates: { searches: string[]; pages: number }[] = [];
    const s = createDraftStream((p) => updates.push({ searches: p.searches, pages: p.pages }));
    s.push(ev({ type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use', name: 'web_search' } })
      + ev({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"believe for it cece winans chords"}' } })
      + ev({ type: 'content_block_stop', index: 0 })
      + ev({ type: 'content_block_start', index: 1, content_block: { type: 'web_search_tool_result', content: [{ type: 'web_search_result' }, { type: 'web_search_result' }] } })
      + ev({ type: 'content_block_start', index: 2, content_block: { type: 'text' } })
      + ev({ type: 'content_block_start', index: 3, content_block: { type: 'tool_use', name: 'chord_chart' } })
      + ev({ type: 'content_block_delta', index: 3, delta: { type: 'input_json_delta', partial_json: '{"found":true,"sections":[{"name":"Verse","bars":["Bb"]}]}' } })
      + ev({ type: 'message_stop' }));
    expect(s.result()).toEqual({ found: true, sections: [{ name: 'Verse', bars: ['Bb'] }] });
    expect(updates.at(-1)).toEqual({ searches: ['believe for it cece winans chords'], pages: 2 });
  });

  it('treats a finished reply with no chart as not found', () => {
    const s = createDraftStream();
    s.push(ev({ type: 'content_block_start', index: 0, content_block: { type: 'text' } }) + ev({ type: 'message_stop' }));
    expect(s.result()).toEqual({ found: false, sections: [] });
  });

  it('surfaces errors and cut-off streams', () => {
    const s = createDraftStream();
    s.push(ev({ type: 'error', error: { message: 'Overloaded' } }));
    expect(() => s.result()).toThrow('Overloaded');
    const t = createDraftStream();
    t.push(ev({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{"found":tr' } }));
    expect(() => t.result()).toThrow(/cut off/);
  });
});
