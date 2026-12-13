import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { draftChart, identifyVideo, type Identified } from '@/data/chartService';
import { useSaveSong, type SongDraft } from '@/data/songs';
import { parseYouTube } from '@/songs/youtube';
import { Button, Card, Field, PageTitle } from '@/components/ui';
import { ErrorNote } from '@/components/feedback';
import { VideoEmbed } from '@/components/VideoEmbed';

const input = 'min-h-11 w-full rounded-[10px] border border-line bg-field px-3 text-[16px] text-ink';

type Phase = 'link' | 'identifying' | 'confirm' | 'drafting' | 'saving' | 'unknown';

const emptyDraft = (title: string, artist: string, youtube_id: string | null): SongDraft => ({
  title, artist, youtube_id, song_key: 'C', bpm: 90, beats_per_bar: 4, notes: '',
  sections: [{ name: 'Verse', bars: '| % | % | % | % |', unsure: [] }], form: [0],
});

export default function AddSong() {
  const navigate = useNavigate();
  const save = useSaveSong();
  const [phase, setPhase] = useState<Phase>('link');
  const [link, setLink] = useState('');
  const [found, setFound] = useState<Identified | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [progress, setProgress] = useState<{ sections: string[]; chars: number; seconds: number }>({ sections: [], chars: 0, seconds: 0 });
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (phase !== 'drafting') return;
    const t = setInterval(() => setProgress((p) => ({ ...p, seconds: p.seconds + 1 })), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const lookUp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!parseYouTube(link)) { setError(new Error('That doesn’t look like a YouTube video link.')); return; }
    setPhase('identifying');
    try {
      const r = await identifyVideo(link);
      setFound(r); setTitle(r.title); setArtist(r.artist); setPhase('confirm');
    } catch (err) { setError(err); setPhase('link'); }
  };

  const startOver = () => {
    abort.current?.abort();
    setFound(null); setTitle(''); setArtist(''); setLink(''); setError(null); setPhase('link');
  };

  const saveAndCheck = async (draft: SongDraft) => {
    setPhase('saving');
    const id = await save.mutateAsync({ draft, status: 'draft' }).catch((err) => { setError(err); return null; });
    if (id) navigate(`/songs/${id}/edit?check=1`, { replace: true });
    else setPhase('confirm');
  };

  const draft = async () => {
    setError(null);
    setPhase('drafting');
    setProgress({ sections: [], chars: 0, seconds: 0 });
    abort.current = new AbortController();
    try {
      const d = await draftChart(title, artist, (sections, chars) => setProgress((p) => ({ ...p, sections, chars })), abort.current.signal);
      if (!d.found) { setPhase('unknown'); return; }
      await saveAndCheck({
        title: title.trim(), artist: artist.trim(), youtube_id: found?.youtube_id ?? null,
        song_key: d.songKey, bpm: d.bpm, beats_per_bar: d.beatsPerBar, notes: d.note,
        sections: d.sections, form: d.form,
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setError(err); setPhase('confirm');
    }
  };

  return (
    <>
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted no-underline hover:text-ink"><ArrowLeft size={16} aria-hidden />My songs</Link>
      <PageTitle>Add a song</PageTitle>

      <Card className="p-5">
        <form onSubmit={lookUp} className="flex flex-col gap-3">
          <Field label="1. Paste a YouTube link to the song">
            <div className="flex flex-wrap gap-2">
              <input className={`${input} flex-1 basis-72`} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" aria-label="YouTube link" disabled={phase !== 'link' && phase !== 'confirm'} />
              <Button type="submit" disabled={!link.trim() || (phase !== 'link' && phase !== 'confirm')}>{phase === 'identifying' ? <><Loader2 size={16} className="animate-spin" aria-hidden />Looking it up…</> : 'Find song'}</Button>
            </div>
          </Field>
          <p className="m-0 text-[13px] text-muted">Any version works, including covers, lyric videos or live takes. The app works out the original song.</p>
        </form>
      </Card>

      {found && phase !== 'link' && phase !== 'identifying' && (
        <Card className="grid gap-5 p-5 md:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex flex-col gap-3">
            <div className="text-[15px] font-semibold">2. Confirm the song</div>
            {!found.is_song && <p className="m-0 text-sm text-accent2">This video may not be a song. Check the title and artist below.</p>}
            <Field label="Title"><input className={input} value={title} onChange={(e) => setTitle(e.target.value)} disabled={phase !== 'confirm'} /></Field>
            <Field label="Artist"><input className={input} value={artist} onChange={(e) => setArtist(e.target.value)} disabled={phase !== 'confirm'} /></Field>
            <div className="text-[13px] text-muted">From the video “{found.video_title}” · {found.channel}</div>
            {phase === 'confirm' && (
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={draft} disabled={!title.trim()}>Draft the chart</Button>
                <Button variant="ghost" onClick={() => saveAndCheck(emptyDraft(title.trim(), artist.trim(), found.youtube_id))} disabled={!title.trim()}>Enter chords myself</Button>
                <button type="button" onClick={startOver} className="min-h-11 px-2 text-sm text-muted hover:text-ink">Use a different video</button>
              </div>
            )}
            <p className="m-0 text-[13px] text-muted">The draft is written from what's known about the song; the app doesn't listen to the video. You'll check it by ear next. No lyrics are stored.</p>
          </div>
          <VideoEmbed id={found.youtube_id} title={found.video_title} />
        </Card>
      )}

      {phase === 'drafting' && (
        <Card className="flex flex-col gap-2 p-5" aria-live="polite" data-testid="draft-progress">
          <div className="flex items-center gap-2 font-semibold"><Loader2 size={18} className="animate-spin text-accent" aria-hidden />Drafting the chart… {progress.seconds}s</div>
          <div className="text-sm text-soft">
            {progress.sections.length
              ? <>Found so far: {progress.sections.join(' · ')}</>
              : progress.chars ? 'Writing…' : 'Asking for the chart. This usually takes 15–40 seconds.'}
          </div>
          <div><Button variant="ghost" onClick={() => { abort.current?.abort(); setPhase('confirm'); }}>Cancel</Button></div>
        </Card>
      )}
      {phase === 'saving' && <Card className="p-5 text-sm text-soft" aria-live="polite">Saving the draft…</Card>}

      {phase === 'unknown' && (
        <Card className="flex flex-col gap-3 p-5">
          <div className="font-semibold">The app doesn't know this song well enough to draft it.</div>
          <p className="m-0 text-sm text-soft">Rather than guess, it left the chart empty. You can fill it in by ear with the video beside you, or check the title and artist and try again.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => saveAndCheck(emptyDraft(title.trim(), artist.trim(), found?.youtube_id ?? null))}>Enter chords myself</Button>
            <Button variant="ghost" onClick={() => setPhase('confirm')}>Change title or artist</Button>
            <Button variant="ghost" onClick={startOver}>Use a different video</Button>
          </div>
        </Card>
      )}

      {error ? <ErrorNote error={error} /> : null}
    </>
  );
}
