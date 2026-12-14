/**
 * Grand-staff score of voiced chords: right hand in treble, bass note in bass clef,
 * chord symbols above, Roman numerals below. Tapping a chord selects it.
 */
import { useEffect, useRef, useState } from 'react';
import { Accidental, Annotation, AnnotationVerticalJustify, Dot, Formatter, Renderer, Stave, StaveConnector, StaveNote, Voice } from 'vexflow/bravura';
import type { Voiced } from '@/songs/playback';

const TIME: Record<number, string> = { 2: '2/4', 3: '3/4', 4: '4/4', 6: '6/8' };
// Length in quarter notes → VexFlow duration (with a dot flag).
const DURATIONS: [number, string, boolean][] = [[4, 'w', false], [3, 'h', true], [2, 'h', false], [1.5, 'q', true], [1, 'q', false], [0.75, '8', true], [0.5, '8', false], [0.25, '16', false]];

function durationOf(quarters: number) {
  const best = DURATIONS.reduce((a, b) => (Math.abs(b[0] - quarters) < Math.abs(a[0] - quarters) ? b : a));
  return { duration: best[1], dotted: best[2] };
}

/** "Bb3" → "bb/3" */
const vfKey = (name: string) => {
  const m = name.match(/^([A-G])([#b]*)(-?\d+)$/);
  return m ? `${m[1].toLowerCase()}${m[2]}/${m[3]}` : 'c/4';
};

/** Key signatures VexFlow knows: majors like "Eb", minors like "F#m". */
const vfKeySig = (songKey: string) => songKey;

export function Score({ voiced, beatsPerBar, songKey, selected, onSelect, follow = false }: {
  voiced: Voiced; beatsPerBar: number; songKey: string; selected: number | null; onSelect: (i: number) => void;
  /** Scroll the page to keep the selected chord in view (during playback). */
  follow?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = host.current;
    if (!el || !width) return;
    // Hold the current height while redrawing, so the page doesn't shrink and lose its scroll position.
    el.style.minHeight = `${el.offsetHeight}px`;
    el.innerHTML = '';
    setFailed(null);
    try {
      draw(el, width);
      el.style.minHeight = '';
      if (follow && selected !== null) keepInView(el.querySelector<SVGElement>('[data-selected="true"]'));
    } catch (e) {
      el.innerHTML = '';
      setFailed(e instanceof Error ? e.message : 'The score could not be drawn.');
    }
  }, [width, voiced, selected, songKey, beatsPerBar, follow]); // eslint-disable-line react-hooks/exhaustive-deps

  function draw(el: HTMLDivElement, w: number) {
    const perRow = w >= 900 ? 4 : w >= 560 ? 3 : 2;
    const rowH = 230;
    const rows = Math.max(1, Math.ceil(voiced.barCount / perRow));
    const renderer = new Renderer(el, Renderer.Backends.SVG);
    renderer.resize(w, rows * rowH + 10);
    const ctx = renderer.getContext();
    const quartersPerBeat = beatsPerBar === 6 ? 0.5 : 1;
    const beatValue = beatsPerBar === 6 ? 8 : 4;
    const keySig = vfKeySig(songKey);
    const firstExtra = 70;
    const barW = (w - 26 - firstExtra) / perRow;

    for (let bar = 0; bar < voiced.barCount; bar++) {
      const col = bar % perRow;
      const row = Math.floor(bar / perRow);
      const first = col === 0;
      const x = 18 + (first ? 0 : firstExtra + col * barW);
      const sw = first ? barW + firstExtra : barW;
      const y = 10 + row * rowH;
      const treble = new Stave(x, y, sw);
      const bass = new Stave(x, y + 100, sw);
      if (first) {
        treble.addClef('treble').addKeySignature(keySig);
        bass.addClef('bass').addKeySignature(keySig);
        if (bar === 0) { treble.addTimeSignature(TIME[beatsPerBar] ?? '4/4'); bass.addTimeSignature(TIME[beatsPerBar] ?? '4/4'); }
      }
      const part = voiced.partStarts.find((p) => p.bar === bar && p.name);
      if (part?.name && voiced.partStarts.length > 1) treble.setSection(part.name, -6);
      treble.setContext(ctx).draw();
      bass.setContext(ctx).draw();
      if (first) {
        new StaveConnector(treble, bass).setType('brace').setContext(ctx).draw();
        new StaveConnector(treble, bass).setType('singleLeft').setContext(ctx).draw();
      }
      new StaveConnector(treble, bass).setType('singleRight').setContext(ctx).draw();

      const barStart = bar * beatsPerBar;
      const inBar = voiced.events.filter((e) => e.bar === bar).sort((a, b) => a.startBeat - b.startBeat);
      const top: StaveNote[] = [];
      const low: StaveNote[] = [];
      const owners: number[] = [];
      let cursor = barStart;
      const rest = (beats: number) => {
        const { duration, dotted } = durationOf(beats * quartersPerBeat);
        const t = new StaveNote({ keys: ['b/4'], duration: `${duration}r` });
        const b = new StaveNote({ keys: ['d/3'], duration: `${duration}r`, clef: 'bass' });
        if (dotted) { Dot.buildAndAttach([t], { all: true }); Dot.buildAndAttach([b], { all: true }); }
        top.push(t); low.push(b); owners.push(-1);
      };
      for (const e of inBar) {
        if (e.startBeat > cursor + 0.01) rest(e.startBeat - cursor);
        const beats = Math.min(e.beats, barStart + beatsPerBar - e.startBeat);
        const { duration, dotted } = durationOf(beats * quartersPerBeat);
        const t = new StaveNote({ keys: e.rhNames.map(vfKey), duration });
        const b = new StaveNote({ keys: [vfKey(e.bassName)], duration, clef: 'bass' });
        if (dotted) { Dot.buildAndAttach([t], { all: true }); Dot.buildAndAttach([b], { all: true }); }
        t.addModifier(new Annotation(e.chord.replace(/#/g, '♯').replace(/([A-G])b/g, '$1♭')).setFont('Georgia', 13, 'bold').setVerticalJustification(AnnotationVerticalJustify.TOP));
        b.addModifier(new Annotation(e.roman).setFont('Georgia', 12, 'bold').setVerticalJustification(AnnotationVerticalJustify.BOTTOM));
        if (e.index === selected) {
          t.setStyle({ fillStyle: '#b5761b', strokeStyle: '#b5761b' });
          b.setStyle({ fillStyle: '#2f6da8', strokeStyle: '#2f6da8' });
        }
        top.push(t); low.push(b); owners.push(e.index);
        cursor = e.startBeat + beats;
      }
      if (cursor < barStart + beatsPerBar - 0.01) rest(barStart + beatsPerBar - cursor);

      const v1 = new Voice({ num_beats: beatsPerBar, beat_value: beatValue }).setMode(Voice.Mode.SOFT).addTickables(top);
      const v2 = new Voice({ num_beats: beatsPerBar, beat_value: beatValue }).setMode(Voice.Mode.SOFT).addTickables(low);
      Accidental.applyAccidentals([v1], keySig);
      Accidental.applyAccidentals([v2], keySig);
      new Formatter().joinVoices([v1]).joinVoices([v2]).format([v1, v2], sw - (first ? firstExtra + 40 : 30));
      v1.draw(ctx, treble);
      v2.draw(ctx, bass);

      [top, low].forEach((notes) => notes.forEach((n, k) => {
        const svg = n.getSVGElement();
        if (!svg || owners[k] < 0) return;
        if (owners[k] === selected) svg.setAttribute('data-selected', 'true');
        svg.style.cursor = 'pointer';
        svg.addEventListener('click', () => select.current(owners[k]));
      }));
    }
  }

  return (
    <div className="overflow-hidden rounded-xl bg-[#f6f2e8] p-1" data-testid="score">
      <div ref={host} className="w-full [&_svg]:block [&_svg]:h-auto [&_svg]:w-full" aria-label="Score of the chords" role="img" />
      {failed && <p className="m-3 text-sm text-[#7a3b12]">The score couldn't be drawn for this section ({failed}). The chords view still works.</p>}
    </div>
  );
}

/** Scroll so the element sits in the upper middle of the screen, only when it has drifted out of the comfortable zone. */
export function keepInView(el: Element | null) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const h = window.innerHeight;
  if (r.top < h * 0.15 || r.bottom > h * 0.6) window.scrollBy({ top: r.top - h * 0.3, behavior: 'smooth' });
}

export default Score;
