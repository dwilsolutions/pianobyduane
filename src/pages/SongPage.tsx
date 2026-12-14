import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Music, Pencil, Play, Square } from 'lucide-react';
import { useDeleteSong, useSong, type Section } from '@/data/songs';
import { formatKey, parseKey } from '@/songs/chart';
import { parseBars } from '@/songs/sections';
import { arrange, voiceParts, type ScoreEvent, type Voiced } from '@/songs/playback';
import { useSettings } from '@/store/settings';
import { Keyboard } from '@/components/Keyboard';
import { playArrangement, playNotes, stopPlayback } from '@/audio/engine';
import { pretty } from '@/theory/notes';
import { Button, Card, PageTitle, Segmented, cx } from '@/components/ui';
import { ConfirmButton, ErrorNote, Loading } from '@/components/feedback';
import { VideoEmbed } from '@/components/VideoEmbed';

const Score = lazy(() => import('@/components/Score'));

/** Same rule the score uses: keep the current bar in the upper middle of the screen. */
function keepInView(el: Element) {
  const r = el.getBoundingClientRect();
  const h = window.innerHeight;
  if (r.top < h * 0.15 || r.bottom > h * 0.6) window.scrollBy({ top: r.top - h * 0.3, behavior: 'smooth' });
}

const TIME: Record<number, string> = { 2: '2/4', 3: '3/4', 4: '4/4', 6: '6/8' };

export default function SongPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const song = useSong(id);
  const del = useDeleteSong();
  const [tab, setTab] = useState<string>('');
  const [sel, setSel] = useState<number | null>(null); // selected or sounding chord (event index)
  const [playing, setPlaying] = useState(false);
  const [video, setVideo] = useState<'original' | 'backing'>('original');
  const view = useSettings((x) => x.sectionView);
  const voicing = useSettings((x) => x.voicing);
  const setSettings = useSettings((x) => x.set);

  useEffect(() => () => stopPlayback(), []);
  useEffect(() => { if (song.data && !tab) setTab(song.data.sections[0]?.id ?? 'whole'); }, [song.data, tab]);

  // In the Chords view, keep the sounding bar on screen while playing.
  useEffect(() => {
    if (!playing || view !== 'chords') return;
    const el = document.querySelector('[data-active-bar="true"]');
    if (el) keepInView(el);
  }, [sel, playing, view]);

  const plays = useMemo(() => {
    const m = new Map<string, number>();
    song.data?.form.forEach((f) => m.set(f, (m.get(f) ?? 0) + 1));
    return m;
  }, [song.data]);

  const voiced = useMemo<Voiced | null>(() => {
    const sd = song.data;
    if (!sd) return null;
    const parts = tab === 'whole'
      ? sd.form.map((f) => sd.sections.find((x) => x.id === f)).filter((x): x is Section => !!x).map((x) => ({ bars: x.bars, name: x.name }))
      : sd.sections.filter((x) => x.id === tab).map((x) => ({ bars: x.bars, name: x.name }));
    return voiceParts(parts, sd.beats_per_bar, sd.song_key, voicing);
  }, [song.data, tab, voicing]);

  if (song.isLoading) return <Loading />;
  if (song.error) return <ErrorNote error={song.error} />;
  if (!song.data) return <><PageTitle>Song not found</PageTitle><Link to="/">Back to My songs</Link></>;
  const s = song.data;
  const key = parseKey(s.song_key);
  const unsure = s.sections.reduce((n, x) => n + x.unsure.length, 0);
  const formSections = s.form.map((f) => s.sections.find((x) => x.id === f)).filter((x): x is Section => !!x);

  const stop = () => { stopPlayback(); setPlaying(false); };
  const switchTab = (t: string) => { stop(); setSel(null); setTab(t); };
  const play = async () => {
    if (playing) { stop(); return; }
    if (!voiced) return;
    const arr = arrange(voiced, s.bpm);
    if (!arr.events.length) return;
    setPlaying(true); setSel(0);
    await playArrangement(arr, { onMarker: setSel, onEnd: () => setPlaying(false) });
  };
  const choose = (i: number) => {
    const e = voiced?.events[i];
    if (!e) return;
    setSel(i);
    if (!playing) void playNotes([e.bass, ...e.rh], 1.2, 0.55);
  };
  const current: ScoreEvent | undefined = voiced?.events[sel ?? 0];
  const activeBar = playing || sel !== null ? current?.bar ?? null : null;

  const section = s.sections.find((x) => x.id === tab);

  return (
    <>
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted no-underline hover:text-ink"><ArrowLeft size={16} aria-hidden />My songs</Link>
      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-2">
          <PageTitle>{s.title}</PageTitle>
          <div className="text-[15px] text-muted">{[s.artist, `Key ${formatKey(key)}`, `${s.bpm} BPM`, TIME[s.beats_per_bar]].filter(Boolean).join(' · ')}</div>
          {s.notes && <p className="m-0 text-sm text-soft">{s.notes}</p>}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link to={`/songs/${s.id}/edit`} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-edge px-4 text-sm font-medium text-ink no-underline hover:bg-surface2"><Pencil size={16} aria-hidden />Edit chart</Link>
            <Link to={`/songs/${s.id}/edit#backing`} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-edge px-4 text-sm font-medium text-ink no-underline hover:bg-surface2"><Music size={16} aria-hidden />{s.backing_youtube_id ? 'Change backing track' : 'Add backing track'}</Link>
            <ConfirmButton label="Delete song" confirmLabel="Delete this song" busy={del.isPending} onConfirm={() => del.mutate(s.id, { onSuccess: () => navigate('/') })} />
          </div>
          {s.status === 'draft' && (
            <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-accent/50 bg-accent/10 p-3 text-sm" data-testid="draft-banner">
              <span>{unsure ? `${unsure} bar${unsure === 1 ? '' : 's'} still to check by ear.` : 'This chart hasn’t been checked by ear yet.'}</span>
              <Link to={`/songs/${s.id}/edit?check=1`} className="font-semibold">Check it now</Link>
            </div>
          )}
        </div>
        {(s.youtube_id || s.backing_youtube_id) && (
          <div className="flex flex-col gap-2" data-testid="video-panel">
            {s.youtube_id && s.backing_youtube_id && (
              <Segmented label="Video" options={[{ id: 'original', name: 'Original' }, { id: 'backing', name: 'Backing track' }]} value={video} onChange={setVideo} />
            )}
            {(() => {
              const id = video === 'backing' && s.backing_youtube_id ? s.backing_youtube_id : s.youtube_id ?? s.backing_youtube_id!;
              return <VideoEmbed key={id} id={id} title={id === s.backing_youtube_id ? `${s.title} backing track` : s.title} />;
            })()}
          </div>
        )}
      </div>

      <div>
        <div className="mb-2 text-[13px] text-muted">Sections · work one at a time</div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Sections">
          {s.sections.map((x) => (
            <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => switchTab(x.id)}
              className={cx('flex min-h-11 min-w-[140px] flex-col items-start rounded-xl border bg-surface px-4 py-2 text-left', tab === x.id ? 'border-accent ring-1 ring-accent' : 'border-line')}>
              <span className="font-semibold">{x.name}</span>
              <span className="text-[12px] text-muted">{(() => { const n = parseBars(x.bars).length; return `${n} bar${n === 1 ? '' : 's'}`; })()} · plays {plays.get(x.id) ?? 0}×</span>
            </button>
          ))}
          <button role="tab" aria-selected={tab === 'whole'} onClick={() => switchTab('whole')}
            className={cx('flex min-h-11 min-w-[140px] flex-col items-start rounded-xl border border-dashed bg-surface px-4 py-2 text-left', tab === 'whole' ? 'border-accent ring-1 ring-accent' : 'border-line')}>
            <span className="font-semibold">Whole song</span>
            <span className="text-[12px] text-muted">Play it top to bottom</span>
          </button>
        </div>
      </div>

      {voiced && (section || tab === 'whole') && (
        <div className="flex flex-col gap-4" data-testid={section ? 'section-view' : 'whole-view'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] text-muted">
              {section ? section.name : 'Whole song'} · Roman numerals in {pretty(key.tonic)} {key.minor ? 'minor' : 'major'} · tap a chord to hear it
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <Segmented label="View" options={[{ id: 'score', name: 'Score' }, { id: 'chords', name: 'Chords' }]} value={view} onChange={(v) => setSettings({ sectionView: v })} />
              <Segmented label="Voicing" options={[{ id: 'close', name: 'Close voicing' }, { id: 'root', name: 'Root position' }]} value={voicing} onChange={(v) => { setSettings({ voicing: v }); }} />
              <Button variant="ghost" onClick={play}>{playing ? <><Square size={16} aria-hidden />Stop</> : <><Play size={16} aria-hidden />{section ? `Hear the ${section.name.toLowerCase()}` : 'Play it through'}</>}</Button>
            </span>
          </div>

          {view === 'score' ? (
            <Suspense fallback={<Card className="p-5 text-sm text-muted">Loading the score…</Card>}>
              <Score voiced={voiced} beatsPerBar={s.beats_per_bar} songKey={s.song_key} selected={activeBar === null ? null : sel} onSelect={choose} follow={playing} />
            </Suspense>
          ) : section ? (
            <BarGrid section={section} voiced={voiced} active={activeBar} onPick={choose} />
          ) : (
            <WholeChords formSections={formSections} voiced={voiced} active={activeBar} onOpen={switchTab} onPick={choose} />
          )}

          {current && (
            <Card className={cx('flex flex-col gap-2 p-3', playing && 'sticky bottom-2 z-10 shadow-[0_-8px_30px_rgba(0,0,0,0.45)]')}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>Keyboard · {current.chord.replace(/#/g, '♯').replace(/([A-G])b/g, '$1♭')}{current.roman ? ` (${current.roman})` : ''}</strong>
                <span className="flex gap-4 text-[13px] text-soft"><span><i className="mr-1.5 inline-block h-3 w-3 rounded-sm bg-[#6fa8dc] align-[-1px]" />Left hand</span><span><i className="mr-1.5 inline-block h-3 w-3 rounded-sm bg-accent align-[-1px]" />Right hand</span></span>
              </div>
              <Keyboard lh={[current.bass]} rh={current.rh} lhNames={[current.bassName]} rhNames={current.rhNames} />
            </Card>
          )}

          {section ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="border-dashed p-4">
                <div className="font-semibold">Moves in this section</div>
                <p className="m-0 mt-1 text-sm text-muted">Coming in stage 2: the 1–2 moves that make the {section.name.toLowerCase()} work, to hear, see and play in other keys.</p>
              </Card>
              <Card className="border-dashed p-4">
                <div className="font-semibold">{section.name} ladder</div>
                <p className="m-0 mt-1 text-sm text-muted">Coming in stage 3: Play it → Voice it → Move it, with a target for each step.</p>
              </Card>
            </div>
          ) : (
            <p className="m-0 text-[13px] text-muted">Whole-song ladder steps (Change it, Own it) arrive in stage 3.</p>
          )}
        </div>
      )}
    </>
  );
}

function BarGrid({ section, voiced, active, onPick }: { section: Section; voiced: Voiced; active: number | null; onPick: (i: number) => void }) {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-surface sm:grid-cols-4" data-testid="bar-grid">
      {parseBars(section.bars).map((b, i) => {
        const events = voiced.events.filter((e) => e.bar === i);
        return (
          <button key={i} type="button" onClick={() => events[0] && onPick(events[0].index)} data-active-bar={active === i}
            className={cx('flex min-h-[92px] flex-col items-start gap-1 border-b border-r border-line px-3 py-2.5 text-left', active === i && 'bg-accent/20', section.unsure.includes(i + 1) && 'bg-accent/10')}>
            <span className="text-[11px] text-muted">Bar {i + 1}{b.repeat ? ' · repeat' : ''}{section.unsure.includes(i + 1) ? ' · check' : ''}</span>
            <span className="font-display text-[22px] font-semibold leading-tight">{events.length ? events.map((e) => e.chord).join(' ') : '–'}</span>
            <span className="text-[13px] font-semibold text-accent2">{events.map((e) => e.roman).join(' ')}</span>
          </button>
        );
      })}
    </div>
  );
}

function WholeChords({ formSections, voiced, active, onOpen, onPick }: {
  formSections: Section[]; voiced: Voiced; active: number | null; onOpen: (id: string) => void; onPick: (i: number) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {formSections.map((x, i) => {
        const start = voiced.partStarts[i]?.bar ?? 0;
        const end = voiced.partStarts[i + 1]?.bar ?? voiced.barCount;
        const here = active !== null && active >= start && active < end;
        return (
          <Card key={i} className={cx('flex flex-col gap-2 p-3', here && 'ring-2 ring-accent')}>
            <div className="flex items-center justify-between"><strong>{i + 1}. {x.name}</strong><button type="button" className="min-h-11 px-2 text-sm text-soft" onClick={() => onOpen(x.id)}>Open</button></div>
            <div className="font-display text-[17px] font-semibold tracking-wide">
              {Array.from({ length: end - start }, (_, k) => start + k).map((bar) => {
                const events = voiced.events.filter((e) => e.bar === bar);
                return (
                  <button key={bar} type="button" onClick={() => events[0] && onPick(events[0].index)} data-active-bar={active === bar} className={cx('mr-1 inline-block rounded px-1.5', active === bar && 'bg-accent text-onaccent')}>
                    {events.map((e) => e.chord).join(' ') || '–'}
                  </button>
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
