import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
let db: PGlite;

/** Run SQL as a signed-in user, the way Supabase applies RLS. */
async function as(user: string, sql: string) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
  try { return await db.query(sql); } finally { await db.exec('reset role;'); }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated nologin; create role anon nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
    grant usage on schema public to authenticated, anon;
    insert into auth.users values ('${A}'), ('${B}');
  `);
  await db.exec(readFileSync('supabase/migrations/0005_song_first.sql', 'utf8'));
  await db.exec(readFileSync('supabase/migrations/0005_song_first.sql', 'utf8')); // re-runnable
  await db.exec(readFileSync('supabase/migrations/0006_backing_track.sql', 'utf8'));
  await db.exec(readFileSync('supabase/migrations/0006_backing_track.sql', 'utf8')); // re-runnable
});

describe('song-first tables', () => {
  it('keeps songs and sections private to their owner', async () => {
    const song = (await as(A, `insert into public.my_songs (user_id, title, youtube_id) values ('${A}', 'Mine', 'D6llpCStZG0') returning id`)).rows[0] as { id: string };
    await as(A, `insert into public.my_song_sections (song_id, user_id, name, bars, unsure) values ('${song.id}', '${A}', 'Verse', '| C | G |', '{2}')`);
    expect((await as(B, 'select count(*)::int n from public.my_songs')).rows[0]).toEqual({ n: 0 });
    expect((await as(B, 'select count(*)::int n from public.my_song_sections')).rows[0]).toEqual({ n: 0 });
    // B can't attach a section to A's song, even claiming to be B.
    await expect(as(B, `insert into public.my_song_sections (song_id, user_id, name) values ('${song.id}', '${B}', 'Sneaky')`)).rejects.toThrow();
    await expect(as(B, `insert into public.my_songs (user_id, title) values ('${A}', 'Not mine')`)).rejects.toThrow();
    const upd = await as(B, `update public.my_songs set title = 'x' where id = '${song.id}'`);
    expect(upd.affectedRows).toBe(0);
  });

  it('validates fields', async () => {
    await expect(as(A, `insert into public.my_songs (user_id, title, youtube_id) values ('${A}', 'Bad link', 'nope')`)).rejects.toThrow();
    await expect(as(A, `insert into public.my_songs (user_id, title, bpm) values ('${A}', 'Too fast', 999)`)).rejects.toThrow();
    await expect(as(A, `insert into public.my_songs (user_id, title, song_key) values ('${A}', 'Bad key', 'H')`)).rejects.toThrow();
    await expect(as(A, `insert into public.my_songs (user_id, title, beats_per_bar) values ('${A}', 'Odd time', 5)`)).rejects.toThrow();
    await expect(as(A, `insert into public.my_songs (user_id, title) values ('${A}', '')`)).rejects.toThrow();
  });

  it('deletes sections with their song and tracks updates', async () => {
    const song = (await as(A, `insert into public.my_songs (user_id, title) values ('${A}', 'Temp') returning id, updated_at`)).rows[0] as { id: string; updated_at: Date };
    await as(A, `insert into public.my_song_sections (song_id, user_id, name) values ('${song.id}', '${A}', 'Chorus')`);
    await as(A, `update public.my_songs set form = (select array_agg(id) from public.my_song_sections where song_id = '${song.id}') where id = '${song.id}'`);
    const after = (await as(A, `select array_length(form, 1) n from public.my_songs where id = '${song.id}'`)).rows[0];
    expect(after).toEqual({ n: 1 });
    await as(A, `delete from public.my_songs where id = '${song.id}'`);
    expect((await as(A, `select count(*)::int n from public.my_song_sections where song_id = '${song.id}'`)).rows[0]).toEqual({ n: 0 });
  });

  it('stores an optional backing-track video and checks it', async () => {
    const ok = await as(A, `insert into public.my_songs (user_id, title, backing_youtube_id) values ('${A}', 'With backing', 'D6llpCStZG0') returning backing_youtube_id`);
    expect(ok.rows[0]).toEqual({ backing_youtube_id: 'D6llpCStZG0' });
    await expect(as(A, `insert into public.my_songs (user_id, title, backing_youtube_id) values ('${A}', 'Bad', 'not a video')`)).rejects.toThrow();
  });

  it('gives nothing to anonymous visitors', async () => {
    await db.exec('set role anon;');
    await expect(db.query('select * from public.my_songs')).rejects.toThrow();
    await db.exec('reset role;');
  });
});
