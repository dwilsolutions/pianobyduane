import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Check, Loader2, Play, Plus, RefreshCw, Square, X } from 'lucide-react';
import { draftChart, type DraftStatus } from '@/data/chartService';
import { DraftStatusText } from '@/components/DraftStatusText';
import { MAJOR_KEYS, MINOR_KEYS, pretty } from '@/theory/notes';
import { draftProblems, toDraft, useDeleteSong, useSaveSong, useSong, type SongDraft } from '@/data/songs';
import { formatBars, parseBars } from '@/songs/sections';
import { backingSearches, parseYouTube } from '@/songs/youtube';
import { arrange, chordNotes, voiceParts } from '@/songs/playback';
import { playArrangement, playNotes, stopPlayback } from '@/audio/engine';
import { Button, Card, Field, PageTitle, Select, cx } from '@/components/ui';
import { ConfirmButton, ErrorNote, Loading } from '@/components/feedback';
import { VideoEmbed } from '@/components/VideoEmbed';

const input = 'min-h-11 rounded-[10px] border border-line bg-field px-3 text-[16px] text-ink';
const KEYS = [...MAJOR_KEYS, ...MINOR_KEYS.map((k) => `${k}m`)];
const TIMES = [{ v: 4, n: '4/4' }, { v: 3, n: '3/4' }, { v: 2, n: '2/4' }, { v: 6, n: '6/8' }] as const;

/** Bars of a section as editable text cells. */
const toCells = (bars: string) => parseBars(bars).map((b) => (b.repeat ? '%' : b.tokens.join(' ')));
const fromCells = (cells: string[]) => formatBars(cells.map((c) => c.trim()).filter(Boolean).map((c) => c.split(/\s+/)));

export default function SongEditor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const checking = params.get('check') === '1';
  const navigate = useNavigate();
  const song = useSong(id);
  const save = useSaveSong();
  const del = useDeleteSong();
  const [d, setD] = useState<SongDraft | null>(null);
  const [link, setLink] = useState('');
  const [backingLink, setBackingLink] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [playing, setPlaying] = useState<{ section: number; bar: number } | null>(null);
  const [redraft, setRedraft] = useState<{ state: 'idle' | 'asking' | 'working' | 'unknown'; status: DraftStatus | null; error: unknown }>({ state: 'idle', status: null, error: null });

  useEffect(() => {
    if (song.data && !d) {
      setD(toDraft(song.data));
      setLink(song.data.youtube_id ? `https://www.youtube.com/watch?v=${song.data.youtube_id}` : '');
      setBackingLink(song.data.backing_youtube_id ? `https://www.youtube.com/watch?v=${song.data.backing_youtube_id}` : '');
    }
  }, [song.data, d]);
  useEffect(() => () => stopPlayback(), []);
  // "Add backing track" links here with #backing: jump to that box once the form is showing.
  const location = useLocation();
  useEffect(() => {
    if (d && location.hash === '#backing') {
      const el = document.getElementById('backing');
      el?.scrollIntoView({ block: 'center' });
      el?.querySelector('input')?.focus({ preventScroll: true });
    }
  }, [d === null, location.hash]); // eslint-disable-line react-hooks/exhaustive-deps

  const unsureTotal = useMemo(() => d?.sections.reduce((n, s) => n + s.unsure.length, 0) ?? 0, [d]);

  if (song.isLoading || (song.data && !d)) return <Loading />;
  if (song.error) return <ErrorNote error={song.error} />;
  if (!song.data || !d) return <><PageTitle>Song not found</PageTitle><Link to="/">Back to My songs</Link></>;

  const set = (patch: Partial<SongDraft>) => setD({ ...d, ...patch });
  const setSection = (i: number, patch: Partial<SongDraft['sections'][number]>) =>
    set({ sections: d.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  const setCell = (si: number, bi: number, value: string) => {
    const cells = toCells(d.sections[si].bars);
    cells[bi] = value;
    setSection(si, { bars: fromCells(cells.map((c) => c || '%')), unsure: d.sections[si].unsure.filter((n) => n !== bi + 1) });
  };
  const confirmBar = (si: number, bar: number) => setSection(si, { unsure: d.sections[si].unsure.filter((n) => n !== bar) });
  const removeBar = (si: number, bi: number) => {
    const cells = toCells(d.sections[si].bars);
    cells.splice(bi, 1);
    const unsure = d.sections[si].unsure.filter((n) => n !== bi + 1).map((n) => (n > bi + 1 ? n - 1 : n));
    setSection(si, { bars: fromCells(cells), unsure });
  };
  const addBar = (si: number) => setSection(si, { bars: fromCells([...toCells(d.sections[si].bars), '%']) });

  const moveSection = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= d.sections.length) return;
    const sections = [...d.sections];
    [sections[i], sections[j]] = [sections[j], sections[i]];
    const form = d.form.map((f) => (f === i ? j : f === j ? i : f));
    set({ sections, form });
  };
  const removeSection = (i: number) => set({
    sections: d.sections.filter((_, j) => j !== i),
    form: d.form.filter((f) => f !== i).map((f) => (f > i ? f - 1 : f)),
  });
  const addSection = () => {
    const n = d.sections.length;
    set({ sections: [...d.sections, { name: `Section ${n + 1}`, bars: '| % |', unsure: [] }], form: [...d.form, n] });
  };

  const play = async (si: number) => {
    if (playing) { stopPlayback(); setPlaying(null); return; }
    const v = voiceParts([{ bars: d.sections[si].bars }], d.beats_per_bar, d.song_key);
    const arr = arrange(v, d.bpm);
    if (!arr.events.length) return;
    setPlaying({ section: si, bar: 0 });
    await playArrangement(arr, { onMarker: (i) => setPlaying({ section: si, bar: v.events[i]?.bar ?? 0 }), onEnd: () => setPlaying(null) });
  };

  /** Replace the chart with a fresh draft (not saved until you press Save). */
  const runRedraft = async () => {
    setRedraft({ state: 'working', status: null, error: null });
    try {
      const nd = await draftChart(d.title, d.artist, (status) => setRedraft((r) => ({ ...r, status })));
      if (!nd.found) { setRedraft({ state: 'unknown', status: null, error: null }); return; }
      setD({ ...d, song_key: nd.songKey, bpm: nd.bpm, beats_per_bar: nd.beatsPerBar, sections: nd.sections, form: nd.form });
      setRedraft({ state: 'idle', status: null, error: null });
    } catch (error) {
      setRedraft({ state: 'idle', status: null, error });
    }
  };

  const submit = async (status: 'draft' | 'ready') => {
    const yt = link.trim() ? parseYouTube(link) : null;
    const bt = backingLink.trim() ? parseYouTube(backingLink) : null;
    const next = { ...d, youtube_id: yt?.id ?? null, backing_youtube_id: bt?.id ?? null, sections: status === 'ready' ? d.sections.map((x) => ({ ...x, unsure: [] })) : d.sections };
    const problems = draftProblems(next);
    if (link.trim() && !yt) problems.unshift('That YouTube link isn’t a video link.');
    if (backingLink.trim() && !bt) problems.unshift('The backing-track link isn\u2019t a YouTube video link.');
    setErrors(problems);
    if (problems.length) return;
    const saved = await save.mutateAsync({ id: song.data!.id, draft: next, status }).catch(() => null);
    if (saved) navigate(`/songs/${saved}`);
  };

  const ytId = parseYouTube(link)?.id ?? null;

  return (
    <>
      <Link to={`/songs/${song.data.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted no-underline hover:text-ink"><ArrowLeft size={16} aria-hidden />Back to song</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <PageTitle>{checking ? 'Check the chart by ear' : `Edit “${song.data.title}”`}</PageTitle>
          <p className="m-0 mt-1 max-w-2xl text-[15px] text-soft">
            Play the video and follow along. Type over any chord that's wrong; one box is one bar. Use <code>.</code> to hold a beat (<code>C . G .</code>), <code>%</code> to repeat the bar.
          </p>
        </div>
        {unsureTotal > 0 && <span className="rounded-full bg-accent/20 px-3 py-1 text-sm font-semibold text-accent2" data-testid="unsure-count">{unsureTotal} bar{unsureTotal === 1 ? '' : 's'} to confirm</span>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          {d.sections.map((s, si) => {
            const cells = toCells(s.bars);
            return (
              <Card key={s.id ?? `new-${si}`} className="flex flex-col gap-3 p-4" data-testid="edit-section">
                <div className="flex flex-wrap items-center gap-2">
                  <input aria-label={`Section ${si + 1} name`} className={`${input} w-48 font-semibold`} value={s.name} onChange={(e) => setSection(si, { name: e.target.value })} />
                  <span className="text-[13px] text-muted">{cells.length} bar{cells.length === 1 ? '' : 's'} · plays {d.form.filter((f) => f === si).length}×</span>
                  <span className="ml-auto flex items-center gap-1">
                    <Button variant="ghost" onClick={() => play(si)} aria-label={`Hear ${s.name}`}>{playing?.section === si ? <Square size={16} aria-hidden /> : <Play size={16} aria-hidden />}{playing?.section === si ? 'Stop' : 'Hear it'}</Button>
                    <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-ink disabled:opacity-30" onClick={() => moveSection(si, -1)} disabled={si === 0} aria-label="Move section up"><ArrowUp size={16} aria-hidden /></button>
                    <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-ink disabled:opacity-30" onClick={() => moveSection(si, 1)} disabled={si === d.sections.length - 1} aria-label="Move section down"><ArrowDown size={16} aria-hidden /></button>
                    <ConfirmButton label="Delete section" confirmLabel="Delete section" onConfirm={() => removeSection(si)} />
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {cells.map((c, bi) => {
                    const unsure = s.unsure.includes(bi + 1);
                    const now = playing?.section === si && playing.bar === bi;
                    return (
                      <div key={bi} className={cx('group relative rounded-[10px] border', unsure ? 'border-accent bg-accent/10' : 'border-line', now && 'ring-2 ring-accent')}>
                        <div className="flex items-center justify-between px-2 pt-1 text-[11px] text-muted">
                          <span>Bar {bi + 1}{unsure ? ' · check' : ''}</span>
                          <span className="flex items-center">
                            {unsure && <button type="button" onClick={() => confirmBar(si, bi + 1)} className="inline-flex h-7 items-center gap-0.5 rounded px-1 text-accent2 hover:text-ink" aria-label={`Bar ${bi + 1} sounds right`}><Check size={13} aria-hidden />OK</button>}
                            <button type="button" onClick={() => removeBar(si, bi)} className="inline-flex h-7 w-7 items-center justify-center text-muted opacity-60 hover:text-danger group-hover:opacity-100" aria-label={`Remove bar ${bi + 1}`}><X size={13} aria-hidden /></button>
                          </span>
                        </div>
                        <input aria-label={`${s.name} bar ${bi + 1}`} value={c} onChange={(e) => setCell(si, bi, e.target.value)}
                          onFocus={() => { const n = chordNotes(c.split(/\s+/)[0]); if (n.length) void playNotes(n, 0.9, 0.5); }}
                          className="w-full bg-transparent px-2 pb-2 font-display text-[20px] font-semibold text-ink outline-none" />
                      </div>
                    );
                  })}
                  <button type="button" onClick={() => addBar(si)} className="min-h-[68px] rounded-[10px] border border-dashed border-line text-sm text-muted hover:text-ink"><Plus size={16} className="inline" aria-hidden /> Bar</button>
                </div>
              </Card>
            );
          })}
          <div><Button variant="ghost" onClick={addSection}><Plus size={16} aria-hidden />Add section</Button></div>

          <Card className="flex flex-col gap-3 p-4">
            <div className="font-semibold">Form: the order the sections are played</div>
            <div className="flex flex-wrap items-center gap-2">
              {d.form.map((f, i) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-full bg-chip py-1 pl-3 pr-1 text-sm">
                  {i + 1}. {d.sections[f]?.name}
                  <button type="button" onClick={() => set({ form: d.form.filter((_, j) => j !== i) })} className="inline-flex h-7 w-7 items-center justify-center text-muted hover:text-danger" aria-label={`Remove ${d.sections[f]?.name} from the form`}><X size={13} aria-hidden /></button>
                </span>
              ))}
              <Select aria-label="Add to form" value="" onChange={(e) => e.target.value !== '' && set({ form: [...d.form, Number(e.target.value)] })}>
                <option value="">+ Add…</option>
                {d.sections.map((s, i) => <option key={i} value={i}>{s.name}</option>)}
              </Select>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-4 lg:self-start">
          {ytId ? <VideoEmbed id={ytId} title={d.title} /> : <Card className="p-4 text-sm text-muted">Add a YouTube link to check the chart against the recording.</Card>}
          <Card className="grid gap-3 p-4">
            <Field label="Title"><input className={input} value={d.title} onChange={(e) => set({ title: e.target.value })} /></Field>
            <Field label="Artist"><input className={input} value={d.artist} onChange={(e) => set({ artist: e.target.value })} /></Field>
            <Field label="YouTube link"><input className={input} value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" /></Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Key"><Select value={d.song_key} onChange={(e) => set({ song_key: e.target.value })}>{KEYS.map((k) => <option key={k} value={k}>{pretty(k)}</option>)}</Select></Field>
              <Field label="BPM"><input type="number" min={30} max={260} className={input} value={d.bpm} onChange={(e) => set({ bpm: Number(e.target.value) })} /></Field>
              <Field label="Time"><Select value={d.beats_per_bar} onChange={(e) => set({ beats_per_bar: Number(e.target.value) as SongDraft['beats_per_bar'] })}>{TIMES.map((t) => <option key={t.v} value={t.v}>{t.n}</option>)}</Select></Field>
            </div>
            <div id="backing" className="flex scroll-mt-4 flex-col gap-2 rounded-xl border border-line p-3" data-testid="backing-track">
              <div className="text-sm font-semibold">Backing track (optional)</div>
              <p className="m-0 text-[13px] text-muted">A version without piano to play along with. Search YouTube, copy the link of one you like and paste it here.</p>
              <div className="flex flex-wrap gap-1.5">
                {backingSearches(d.title, d.artist).map((x) => (
                  <a key={x.label} href={x.url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center rounded-lg border border-edge px-2.5 text-[13px] text-ink no-underline hover:bg-surface2">{x.label}</a>
                ))}
              </div>
              <div className="flex gap-2">
                <input aria-label="Backing track link" className={`${input} min-w-0 flex-1`} value={backingLink} onChange={(e) => setBackingLink(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" />
                {backingLink && <button type="button" onClick={() => setBackingLink('')} className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-danger" aria-label="Remove backing track"><X size={16} aria-hidden /></button>}
              </div>
            </div>
            <Field label="Notes"><textarea className={`${input} min-h-[70px] py-2`} value={d.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
          </Card>
          <Card className="flex flex-col gap-2 p-4">
            {redraft.state === 'idle' && (
              <button type="button" onClick={() => setRedraft({ ...redraft, state: 'asking' })} className="inline-flex min-h-11 items-center gap-2 self-start text-sm text-soft hover:text-ink"><RefreshCw size={16} aria-hidden />Redraft the chart</button>
            )}
            {redraft.state === 'asking' && (
              <>
                <p className="m-0 text-sm text-soft">Ask for a fresh draft of “{d.title}”{d.artist ? ` by ${d.artist}` : ''}? It replaces the sections below. Nothing is saved until you press Save.</p>
                <div className="flex flex-wrap gap-2"><Button onClick={runRedraft} disabled={!d.title.trim()}>Redraft</Button><Button variant="ghost" onClick={() => setRedraft({ ...redraft, state: 'idle' })}>Cancel</Button></div>
              </>
            )}
            {redraft.state === 'working' && <div className="flex items-start gap-2 text-sm text-soft" aria-live="polite"><Loader2 size={16} className="mt-0.5 shrink-0 animate-spin text-accent" aria-hidden /><DraftStatusText status={redraft.status} /></div>}
            {redraft.state === 'unknown' && <div className="text-sm text-soft">No usable chart for this song, from memory or online; your chart is unchanged. <button type="button" className="font-semibold" onClick={() => setRedraft({ ...redraft, state: 'idle' })}>OK</button></div>}
            {redraft.error ? <ErrorNote error={redraft.error} /> : null}
          </Card>
          {errors.length > 0 && <div role="alert" className="rounded-xl border border-danger/40 p-3 text-sm text-danger">{errors.map((e) => <div key={e}>{e}</div>)}</div>}
          {save.error && <ErrorNote error={save.error} />}
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => submit('ready')} disabled={save.isPending}>{save.isPending ? 'Saving…' : unsureTotal ? 'Save: looks right' : 'Save'}</Button>
            {checking && <Button variant="ghost" onClick={() => submit('draft')} disabled={save.isPending}>Save and finish later</Button>}
            <span className="ml-auto"><ConfirmButton label="Delete song" confirmLabel="Delete this song" busy={del.isPending} onConfirm={() => del.mutate(song.data!.id, { onSuccess: () => navigate('/') })} /></span>
          </div>
          {unsureTotal > 0 && <p className="m-0 text-[13px] text-muted">“Save: looks right” keeps your chart and clears the remaining check marks.</p>}
        </div>
      </div>
    </>
  );
}
