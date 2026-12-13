import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useDeleteSong, useSongs } from '@/data/songs';
import { formatKey, parseKey } from '@/songs/chart';
import { Card, PageTitle, cx } from '@/components/ui';
import { ConfirmButton, ErrorNote, Loading } from '@/components/feedback';

export default function Songs() {
  const songs = useSongs();
  const del = useDeleteSong();
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <PageTitle>My songs</PageTitle>
          <p className="m-0 mt-1 max-w-2xl text-[15px] text-soft">One song at a time, one section at a time. Add a song you love and learn the theory inside it.</p>
        </div>
        <Link to="/songs/new" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-accent px-5 font-semibold text-onaccent no-underline hover:bg-accent2"><Plus size={18} aria-hidden />Add a song</Link>
      </div>
      {songs.isLoading && <Loading />}
      {songs.error && <ErrorNote error={songs.error} />}
      {del.error && <ErrorNote error={del.error} />}
      {songs.data && songs.data.length === 0 && (
        <Card className="flex flex-col items-start gap-3 p-6">
          <div className="font-display text-xl font-semibold">No songs yet</div>
          <p className="m-0 text-sm text-soft">Start with a song you already know well. Paste its YouTube link and the app drafts the chart for you to check by ear.</p>
          <Link to="/songs/new" className="font-semibold">Add your first song</Link>
        </Card>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {songs.data?.map((s) => {
          const unsure = s.sections.reduce((n, x) => n + x.unsure.length, 0);
          return (
            <Card key={s.id} className="flex flex-col gap-2 p-4" data-testid="song-card">
              <Link to={`/songs/${s.id}`} className="no-underline">
                <div className="font-display text-[19px] font-semibold leading-tight text-ink">{s.title}</div>
                <div className="text-[13px] text-muted">{[s.artist, `Key ${formatKey(parseKey(s.song_key))}`].filter(Boolean).join(' · ')}</div>
              </Link>
              <div className="flex flex-wrap gap-1.5">
                {s.sections.map((x) => <span key={x.id} className="rounded-full bg-chip px-2.5 py-0.5 text-[12px] text-soft">{x.name}</span>)}
              </div>
              <div className="mt-auto flex items-center justify-between pt-1">
                <span className={cx('text-[13px]', s.status === 'draft' ? 'text-accent2' : 'text-muted')}>
                  {s.status === 'draft' ? (unsure ? `${unsure} bars to check` : 'Not checked yet') : 'Chart checked'}
                </span>
                <ConfirmButton label="Delete" confirmLabel="Delete song" busy={del.isPending} onConfirm={() => del.mutate(s.id)} />
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
