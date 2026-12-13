import { describe, expect, it } from 'vitest';
import { arrange, spellMidi, voiceParts } from '@/songs/playback';
import { slotBeats } from '@/songs/chart';

describe('bar splits', () => {
  it('keeps even splits and makes odd ones writable', () => {
    expect(slotBeats(2, 4)).toEqual([2, 2]);
    expect(slotBeats(4, 4)).toEqual([1, 1, 1, 1]);
    expect(slotBeats(3, 4)).toEqual([1, 1, 2]);
    expect(slotBeats(3, 6)).toEqual([2, 2, 2]);
    expect(slotBeats(2, 3)).toEqual([1, 2]);
  });
});

describe('voicing for score, keyboard and sound', () => {
  const v = voiceParts([{ bars: '| C | G Am | C/E Dm C |', name: 'Chorus' }, { bars: '| Bb . F . |', name: 'Tag' }], 4, 'C');
  it('places every chord in its bar with its length and Roman numeral', () => {
    expect(v.events.map((e) => [e.chord, e.bar, e.startBeat, e.beats, e.roman])).toEqual([
      ['C', 0, 0, 4, 'I'], ['G', 1, 4, 2, 'V'], ['Am', 1, 6, 2, 'vi'],
      ['C/E', 2, 8, 1, 'I⁶'], ['Dm', 2, 9, 1, 'ii'], ['C', 2, 10, 2, 'I'],
      ['Bb', 3, 12, 2, '♭VII'], ['F', 3, 14, 2, 'IV'],
    ]);
    expect(v.barCount).toBe(4);
    expect(v.partStarts).toEqual([{ bar: 0, name: 'Chorus' }, { bar: 3, name: 'Tag' }]);
  });
  it('spells notes from the chord (B-flat, not A-sharp) and puts the slash bass in the bass', () => {
    const bb = v.events[6];
    expect(bb.rhNames.some((n) => n.startsWith('Bb'))).toBe(true);
    expect(bb.rhNames.some((n) => n.startsWith('A#'))).toBe(false);
    expect(v.events[3].bassName).toBe("E2");
    expect(spellMidi(59, ['Cb4'])).toBe('Cb4');
    expect(spellMidi(61, ['C#4'])).toBe('C#4');
  });
  it('root position starts each right-hand chord on its root', () => {
    const r = voiceParts([{ bars: '| C | F | G |' }], 4, 'C', 'root');
    expect(r.events.map((e) => e.rh[0] % 12)).toEqual([0, 5, 7]);
  });
  it('sounds exactly the voiced notes, with a marker per chord', () => {
    const a = arrange(v, 60);
    expect(a.markers.map((m) => m.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(a.markers[3].time).toBe(8);
    expect(a.events[1].notes).toEqual(v.events[0].rh);
    expect(a.lengthSec).toBe(16);
  });
});
