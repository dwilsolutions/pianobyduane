/** Accompaniment patterns: pure functions that turn one chord into timed note events (in beats). */

export interface NoteEvent {
  t: number; // beat offset within the chord
  notes: number[]; // midi
  d: number; // duration in beats
  v: number; // velocity 0–1
}

export interface PatternContext {
  rh: number[]; // right-hand voicing, midi ascending
  bass: number; // bass midi
  beats: number;
  minor: boolean; // chord has a minor 3rd
}

export interface RhythmPattern {
  id: string;
  name: string;
  feel: 'straight' | 'swing';
  description: string;
  gen: (ctx: PatternContext) => NoteEvent[];
}

const SW = 2 / 3; // swung eighth-note offbeat position within a beat

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const ev = (t: number, notes: number[], d: number, v = 0.7): NoteEvent => ({ t, notes, d, v });

export const RHYTHMS: RhythmPattern[] = [
  { id: 'block', name: 'Block chords', feel: 'straight', description: 'Whole chord on the downbeat, held. Best for hearing the harmony.',
    gen: ({ rh, bass, beats }) => [ev(0, [bass, ...rh], beats * 0.95, 0.65)] },
  { id: 'pulse8', name: 'Driving eighths', feel: 'straight', description: 'Right-hand chords on every eighth note over a quarter-note root: rock and rock \'n\' roll.',
    gen: ({ rh, bass, beats }) => [
      ...range(beats).map((b) => ev(b, [bass], 0.9, 0.75)),
      ...range(beats * 2).map((i) => ev(i / 2, rh, 0.4, i % 2 ? 0.5 : 0.7)),
    ] },
  { id: 'ballad', name: 'Broken-chord ballad', feel: 'straight', description: 'Bass on beats 1 and 3, right hand broken into eighth notes: pop ballads and singer-songwriter accompaniment.',
    gen: ({ rh, bass, beats }) => {
      const seq = [...rh, ...rh.slice(1, -1).reverse()];
      return [
        ...range(beats).filter((b) => b % 2 === 0).map((b) => ev(b, [bass], 1.9, 0.7)),
        ...range(beats * 2).map((i) => ev(i / 2, [seq[i % seq.length]], 0.6, 0.5)),
      ];
    } },
  { id: 'shuffle', name: 'Shuffle comp', feel: 'swing', description: 'Left hand rocks root–5th / root–6th in swung eighths; right hand hits on 2 and 4.',
    gen: ({ rh, bass, beats }) => [
      ...range(beats).flatMap((b) => {
        const upper = bass + (b % 4 < 2 ? 7 : 9);
        return [ev(b, [bass, upper], 0.55, 0.65), ev(b + SW, [bass, upper], 0.3, 0.5)];
      }),
      ...range(beats).filter((b) => b % 2 === 1).map((b) => ev(b, rh, 0.4, 0.6)),
    ] },
  { id: 'boogie', name: 'Boogie-woogie bass', feel: 'swing', description: 'Walking swung-eighth left hand (1–3–5–6–♭7–6–5–3) with right-hand stabs.',
    gen: ({ rh, bass, beats, minor }) => {
      const walk = [0, minor ? 3 : 4, 7, 9, 10, 9, 7, minor ? 3 : 4];
      return [
        ...range(beats * 2).map((i) => ev(Math.floor(i / 2) + (i % 2 ? SW : 0), [bass + walk[i % 8]], 0.3, i % 2 ? 0.5 : 0.7)),
        ...range(beats).filter((b) => b % 2 === 0).map((b) => ev(b + 1 + SW, rh, 0.25, 0.6)).filter((e) => e.t < beats),
      ];
    } },
  { id: 'pop-sync', name: 'Syncopated pop comp', feel: 'straight', description: 'Right-hand hits on 1, the "and" of 2 and 4; bass on 1 and 3. The anticipation pushes the chorus forward.',
    gen: ({ rh, bass, beats }) => [
      ...range(beats).filter((b) => b % 2 === 0).map((b) => ev(b, [bass], 1.6, 0.7)),
      ...range(Math.ceil(beats / 4)).flatMap((k) => [[0, 0.9, 0.7], [1.5, 1.2, 0.75], [3, 0.45, 0.6]].map(([t, d, v]) => ev(4 * k + t, rh, d, v))).filter((e) => e.t < beats),
    ] },
  { id: 'two-step', name: 'Country two-step', feel: 'straight', description: 'Alternating bass (root on 1, fifth on 3) with short right-hand chords on 2 and 4: the "boom-chick" of country and folk.',
    gen: ({ rh, bass, beats }) => [
      ...range(beats).filter((b) => b % 2 === 0).map((b) => ev(b, [b % 4 === 0 ? bass : bass + 7], 0.9, 0.75)),
      ...range(beats).filter((b) => b % 2 === 1).map((b) => ev(b, rh, 0.4, 0.6)),
    ] },
  { id: 'waltz', name: 'Waltz (3/4)', feel: 'straight', description: 'Bass on beat 1, chords on 2 and 3. Every other bar the bass moves to the fifth.',
    gen: ({ rh, bass, beats }) => range(Math.ceil(beats / 3)).flatMap((k) => [
      ev(3 * k, [k % 2 === 0 ? bass : bass + 7], 0.9, 0.75),
      ev(3 * k + 1, rh, 0.5, 0.55),
      ev(3 * k + 2, rh, 0.5, 0.5),
    ]).filter((e) => e.t < beats) },
  { id: 'triplet-ballad', name: 'Triplet ballad', feel: 'swing', description: 'Repeated right-hand chords in triplets over a bass on 1 and 3: the slow Nashville and 1950s ballad feel.',
    gen: ({ rh, bass, beats }) => [
      ...range(beats).filter((b) => b % 2 === 0).map((b) => ev(b, [bass], 1.8, 0.7)),
      ...range(beats * 3).map((i) => ev(i / 3, rh, 0.28, i % 3 === 0 ? 0.55 : 0.4)),
    ] },
  { id: 'skank', name: 'Offbeat skank', feel: 'straight', description: 'Short right-hand chords on every "and"; the bass leaves space. Reggae and ska.',
    gen: ({ rh, bass, beats }) => [
      ...range(beats).filter((b) => b % 2 === 0).map((b) => ev(b, [bass], 1.4, 0.7)),
      ...range(beats).map((b) => ev(b + 0.5, rh, 0.18, 0.65)),
    ] },
  { id: 'bossa', name: 'Bossa nova', feel: 'straight', description: 'Root on 1, fifth anticipating 3; syncopated right-hand comping. Use for Brazilian material, not Afro-Cuban.',
    gen: ({ rh, bass, beats }) => [
      ...range(beats).filter((b) => b % 2 === 0).flatMap((b) => [ev(b, [bass], 1.4, 0.7), ev(b + 1.5, [bass + 7], 0.5, 0.55)]).filter((e) => e.t < beats),
      ...[0, 1.5, 2.5].flatMap((t) => range(Math.ceil(beats / 4)).map((k) => ev(t + 4 * k, rh, 0.4, 0.55))).filter((e) => e.t < beats),
    ] },
  { id: 'funk16', name: 'Sixteenth-note funk', feel: 'straight', description: 'Short, muted right-hand stabs on sixteenth-note offbeats over a syncopated bass.',
    gen: ({ rh, bass, beats }) => range(Math.ceil(beats / 4)).flatMap((k) => [
      ...[[0, 0.4], [1.75, 0.2], [2, 0.4], [3.5, 0.3]].map(([t, d]) => ev(4 * k + t, [bass], d, 0.75)),
      ...[0.5, 0.75, 1.5, 2.25, 2.75, 3.25].map((t) => ev(4 * k + t, rh, 0.12, 0.6)),
    ]).filter((e) => e.t < beats) },
  { id: 'arpeggio', name: 'Arpeggio ostinato', feel: 'straight', description: 'Continuous eighth-note arpeggio over a held bass: film, minimalist and Romantic textures.',
    gen: ({ rh, bass, beats }) => {
      const up = [...rh, rh[0] + 12];
      const seq = [...up, ...up.slice(1, -1).reverse()];
      return [ev(0, [bass], beats * 0.98, 0.6), ...range(beats * 2).map((i) => ev(i / 2, [seq[i % seq.length]], 0.9, 0.45))];
    } },
];

export const rhythmById = (id: string): RhythmPattern => {
  const r = RHYTHMS.find((x) => x.id === id);
  if (!r) throw new Error(`Unknown rhythm ${id}`);
  return r;
};
