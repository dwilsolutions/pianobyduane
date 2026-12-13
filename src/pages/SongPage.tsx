import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Play, Square } from 'lucide-react';
import { useDeleteSong, useSong, type Section } from '@/data/songs';
import { formatKey, parseKey } from '@/songs/chart';
import { isHold, parseBars } from '@/songs/sections';
import { arrangeBars, chordNotes } from '@/songs/playback';
import { romanNumeral } from '@/theory/roman';
import { playArrangement, playNotes, stopPlayback } from '@/audio/engine';
import { pretty } from '@/theory/notes';
import { Button, Card, PageTitle, cx } from '@/components/ui';
import { ConfirmButton, ErrorNote, Loading } from '@/components/feedback';
import { VideoEmbed } from '@/components/VideoEmbed';

const TIME: Record<number, string> = { 2: '2/4', 3: '3/4', 4: '4/4', 6: '6/8' };

export default function SongPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const song = useSong(id);
  const del = useDeleteSong();
  const [tab, setTab] = useState<string>('');
  const [now, setNow] = useState<number | null>(null); // global bar index while playing
  const [playingTab, setPlayingTab] = useState<string | null>(null);

  useEffect(() => () => stopPlayback(), []);
  useEffect(() => { if (song.data && !tab) setTab(song.data.sections[0]?.id ?? 'whole'); }, [song.data, tab]);

  const plays = useMemo(() => {
    const m = new Map<string, number>();
    song.data?.form.forEach((f) => m.set(f, (m.get(f) ?? 0) + 1));
    return m;
  }, [song.data]);

  if (song.isLoading) return <Loading />;
  if (song.error) return <ErrorNote error={song.error} />;
  if (!song.data) return <><PageTitle>Song not found</PageTitle><Link to="/">Back to My songs</Link></>;
  const s = song.data;
  const key = parseKey(s.song_key);
  const unsure = s.sections.reduce((n, x) => n + x.unsure.length, 0);
  const formSections = s.form.map((f) => s.sections.find((x) => x.id === f)).filter((x): x is Section => !!x);

  const stop = () => { stopPlayback(); setNow(null); setPlayingTab(null); };
  const play = async (which: string, parts: Section[]) => {
    if (playingTab) { stop(); return; }
    const arr = arrangeBars(parts.map((p) => ({ bars: p.bars })), s.beats_per_bar, s.bpm);
    if (!arr.events.length) return;
    setPlayingTab(which); setNow(0);
    await playArrangement(arr, { onMarker: setNow, onEnd: () => { setNow(null); setPlayingTab(null); } });
  };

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
            <ConfirmButton label="Delete song" confirmLabel="Delete this song" busy={del.isPending} onConfirm={() => del.mutate(s.id, { onSuccess: () => navigate('/') })} />
          </div>
          {s.status === 'draft' && (
            <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-accent/50 bg-accent/10 p-3 text-sm" data-testid="draft-banner">
              <span>{unsure ? `${unsure} bar${unsure === 1 ? '' : 's'} still to check by ear.` : 'This chart hasn’t been checked by ear yet.'}</span>
              <Link to={`/songs/${s.id}/edit?check=1`} className="font-semibold">Check it now</Link>
            </div>
          )}
        </div>
        {s.youtube_id && <VideoEmbed id={s.youtube_id} title={s.title} />}
      </div>

      <div>
        <div className="mb-2 text-[13px] text-muted">Sections · work one at a time</div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Sections">
          {s.sections.map((x) => (
            <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => { stop(); setTab(x.id); }}
              className={cx('flex min-h-11 min-w-[140px] flex-col items-start rounded-xl border bg-surface px-4 py-2 text-left', tab === x.id ? 'border-accent ring-1 ring-accent' : 'border-line')}>
              <span className="font-semibold">{x.name}</span>
              <span className="text-[12px] text-muted">{(() => { const n = parseBars(x.bars).length; return `${n} bar${n === 1 ? '' : 's'}`; })()} · plays {plays.get(x.id) ?? 0}×</span>
            </button>
          ))}
          <button role="tab" aria-selected={tab === 'whole'} onClick={() => { stop(); setTab('whole'); }}
            className={cx('flex min-h-11 min-w-[140px] flex-col items-start rounded-xl border border-dashed bg-surface px-4 py-2 text-left', tab === 'whole' ? 'border-accent ring-1 ring-accent' : 'border-line')}>
            <span className="font-semibold">Whole song</span>
            <span className="text-[12px] text-muted">Play it top to bottom</span>
          </button>
        </div>
      </div>

      {section && (
        <div className="flex flex-col gap-4" data-testid="section-view">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] text-muted">{section.name} · Roman numerals in {pretty(key.tonic)} {key.minor ? 'minor' : 'major'} · tap a bar to hear it</span>
            <Button variant="ghost" onClick={() => play(section.id, [section])}>{playingTab === section.id ? <><Square size={16} aria-hidden />Stop</> : <><Play size={16} aria-hidden />Hear the {section.name.toLowerCase()}</>}</Button>
          </div>
          <BarGrid section={section} keyName={s.song_key} active={playingTab === section.id ? now : null} />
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
        </div>
      )}

      {tab === 'whole' && (
        <div className="flex flex-col gap-3" data-testid="whole-view">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] text-muted">{formSections.length} parts in order</span>
            <Button variant="ghost" onClick={() => play('whole', formSections)}>{playingTab === 'whole' ? <><Square size={16} aria-hidden />Stop</> : <><Play size={16} aria-hidden />Play it through</>}</Button>
          </div>
          {(() => {
            let offset = 0;
            return formSections.map((x, i) => {
              const start = offset;
              const count = parseBars(x.bars).length;
              offset += count;
              const here = playingTab === 'whole' && now !== null && now >= start && now < start + count;
              return (
                <Card key={i} className={cx('flex flex-col gap-2 p-3', here && 'ring-2 ring-accent')}>
                  <div className="flex items-center justify-between"><strong>{i + 1}. {x.name}</strong><button type="button" className="min-h-11 px-2 text-sm text-soft" onClick={() => { stop(); setTab(x.id); }}>Open</button></div>
                  <div className="font-display text-[17px] font-semibold tracking-wide">
                    {parseBars(x.bars).map((b, bi) => <span key={bi} className={cx('mr-1 inline-block rounded px-1.5', here && now === start + bi && 'bg-accent text-onaccent')}>{b.tokens.filter((t) => !isHold(t)).join(' ') || '–'}</span>)}
                  </div>
                </Card>
              );
            });
          })()}
          <p className="m-0 text-[13px] text-muted">Whole-song ladder steps (Change it, Own it) arrive in stage 3.</p>
        </div>
      )}
    </>
  );
}

function BarGrid({ section, keyName, active }: { section: Section; keyName: string; active: number | null }) {
  const key = parseKey(keyName);
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-surface sm:grid-cols-4" data-testid="bar-grid">
      {parseBars(section.bars).map((b, i) => {
        const chords = b.tokens.filter((t) => !isHold(t) && t !== '%');
        return (
          <button key={i} type="button" onClick={() => { const n = chordNotes(chords[0] ?? ''); if (n.length) void playNotes(n, 1.1, 0.55); }}
            className={cx('flex min-h-[92px] flex-col items-start gap-1 border-b border-r border-line px-3 py-2.5 text-left', active === i && 'bg-accent/20', section.unsure.includes(i + 1) && 'bg-accent/10')}>
            <span className="text-[11px] text-muted">Bar {i + 1}{b.repeat ? ' · repeat' : ''}{section.unsure.includes(i + 1) ? ' · check' : ''}</span>
            <span className="font-display text-[22px] font-semibold leading-tight">{chords.length ? chords.join(' ') : '–'}</span>
            <span className="text-[13px] font-semibold text-accent2">{chords.map((c) => romanNumeral(c, key) ?? '').join(' ')}</span>
          </button>
        );
      })}
    </div>
  );
}
