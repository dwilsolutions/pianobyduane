import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { useUserId } from '@/auth/AuthProvider';
import { badTokens } from '@/songs/sections';

export interface Section {
  id: string;
  song_id: string;
  position: number;
  name: string;
  bars: string;
  unsure: number[];
}
export interface Song {
  id: string;
  title: string;
  artist: string;
  youtube_id: string | null;
  backing_youtube_id: string | null;
  song_key: string;
  bpm: number;
  beats_per_bar: 2 | 3 | 4 | 6;
  form: string[];
  status: 'draft' | 'ready';
  notes: string;
  updated_at: string;
  sections: Section[];
}

/** What the editor works on. Sections without an id are new. form holds indexes into sections. */
export interface SongDraft {
  title: string;
  artist: string;
  youtube_id: string | null;
  backing_youtube_id: string | null;
  song_key: string;
  bpm: number;
  beats_per_bar: 2 | 3 | 4 | 6;
  notes: string;
  sections: { id?: string; name: string; bars: string; unsure: number[] }[];
  form: number[];
}

export const songFields = z.object({
  title: z.string().trim().min(1, 'Give the song a title.').max(200),
  artist: z.string().trim().max(200),
  youtube_id: z.string().regex(/^[A-Za-z0-9_-]{11}$/).nullable(),
  backing_youtube_id: z.string().regex(/^[A-Za-z0-9_-]{11}$/).nullable(),
  song_key: z.string().regex(/^[A-G][#b]?m?$/, 'Choose a key.'),
  bpm: z.number().int().min(30, 'Tempo is at least 30.').max(260, 'Tempo is at most 260.'),
  beats_per_bar: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(6)]),
  notes: z.string().max(4000),
});

/** Problems that stop a save, in plain words. */
export function draftProblems(d: SongDraft): string[] {
  const out: string[] = [];
  const parsed = songFields.safeParse(d);
  if (!parsed.success) out.push(...parsed.error.issues.map((i) => i.message));
  if (!d.sections.length) out.push('Add at least one section.');
  const names = new Set<string>();
  d.sections.forEach((s, i) => {
    const name = s.name.trim();
    if (!name) out.push(`Section ${i + 1} needs a name.`);
    else if (names.has(name.toLowerCase())) out.push(`Two sections are called “${name}”. Give them different names.`);
    names.add(name.toLowerCase());
    const bad = badTokens(s.bars);
    if (bad.length) out.push(`${name || `Section ${i + 1}`}: “${bad[0]}” isn't a chord symbol.`);
  });
  return [...new Set(out)];
}

const KEY = ['my-songs'] as const;
const COLS = 'id, title, artist, youtube_id, backing_youtube_id, song_key, bpm, beats_per_bar, form, status, notes, updated_at, sections:my_song_sections(id, song_id, position, name, bars, unsure)';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export function useSongs() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const rows = check<Song[]>(await supabase.from('my_songs').select(COLS).order('updated_at', { ascending: false }));
      return rows.map((s) => ({ ...s, sections: [...s.sections].sort((a, b) => a.position - b.position) }));
    },
  });
}

export function useSong(id: string | undefined) {
  const q = useSongs();
  return { ...q, data: id ? q.data?.find((s) => s.id === id) : undefined };
}

export const toDraft = (s: Song): SongDraft => ({
  title: s.title, artist: s.artist, youtube_id: s.youtube_id, backing_youtube_id: s.backing_youtube_id ?? null, song_key: s.song_key, bpm: s.bpm, beats_per_bar: s.beats_per_bar, notes: s.notes,
  sections: s.sections.map((x) => ({ id: x.id, name: x.name, bars: x.bars, unsure: x.unsure })),
  form: s.form.map((fid) => s.sections.findIndex((x) => x.id === fid)).filter((i) => i >= 0),
});

/**
 * Create or update a song with its sections in one go.
 * Sections removed in the editor are deleted; new ones are inserted; the form is saved as section ids.
 */
export function useSaveSong() {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async ({ id, draft, status }: { id?: string; draft: SongDraft; status: 'draft' | 'ready' }) => {
      const problems = draftProblems(draft);
      if (problems.length) throw new Error(problems[0]);
      const fields = { ...songFields.parse(draft), status };
      const song = id
        ? check<{ id: string }>(await supabase.from('my_songs').update(fields).eq('id', id).select('id').single())
        : check<{ id: string }>(await supabase.from('my_songs').insert({ user_id: userId, ...fields }).select('id').single());

      if (id) {
        const keep = draft.sections.map((s) => s.id).filter(Boolean) as string[];
        const existing = check<{ id: string }[]>(await supabase.from('my_song_sections').select('id').eq('song_id', song.id));
        const gone = existing.map((e) => e.id).filter((e) => !keep.includes(e));
        if (gone.length) check(await supabase.from('my_song_sections').delete().in('id', gone));
      }
      const ids: string[] = [];
      for (const [position, s] of draft.sections.entries()) {
        const row = { name: s.name.trim(), bars: s.bars.trim(), unsure: s.unsure, position };
        const saved = s.id
          ? check<{ id: string }>(await supabase.from('my_song_sections').update(row).eq('id', s.id).select('id').single())
          : check<{ id: string }>(await supabase.from('my_song_sections').insert({ ...row, song_id: song.id, user_id: userId }).select('id').single());
        ids.push(saved.id);
      }
      const form = draft.form.map((i) => ids[i]).filter(Boolean);
      check(await supabase.from('my_songs').update({ form: form.length ? form : ids }).eq('id', song.id));
      return song.id;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteSong() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { check(await supabase.from('my_songs').delete().eq('id', id)); },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
