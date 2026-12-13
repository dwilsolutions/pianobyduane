-- PianoByDuane, song-first rebuild (stage 1): your songs and their sections.
-- Safe to run more than once. Earlier tables from the previous app are left untouched.

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create table if not exists public.my_songs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  artist text not null default '' check (length(artist) <= 200),
  youtube_id text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  song_key text not null default 'C' check (song_key ~ '^[A-G][#b]?m?$'),
  bpm int not null default 90 check (bpm between 30 and 260),
  beats_per_bar int not null default 4 check (beats_per_bar in (2, 3, 4, 6)),
  -- Section ids in the order they are played (repeats allowed).
  form uuid[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'ready')),
  notes text not null default '' check (length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.my_song_sections (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.my_songs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  position int not null default 0,
  name text not null check (length(name) between 1 and 60),
  -- Bar notation, e.g. "| C | G | Am | F |"; "." holds a chord for a beat, "%" repeats the bar.
  bars text not null default '' check (length(bars) <= 4000),
  -- Bar numbers (from 1) the draft was unsure about; cleared once checked by ear.
  unsure int[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists my_song_sections_song on public.my_song_sections (song_id, position);
create index if not exists my_songs_user on public.my_songs (user_id);

alter table public.my_songs enable row level security;
alter table public.my_song_sections enable row level security;

drop policy if exists "own rows" on public.my_songs;
create policy "own rows" on public.my_songs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A section must belong to one of your own songs.
drop policy if exists "own rows" on public.my_song_sections;
create policy "own rows" on public.my_song_sections for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.my_songs s where s.id = song_id and s.user_id = (select auth.uid())));

grant select, insert, update, delete on public.my_songs, public.my_song_sections to authenticated;

drop trigger if exists touch_updated_at on public.my_songs;
create trigger touch_updated_at before update on public.my_songs for each row execute function public.touch_updated_at();
drop trigger if exists touch_updated_at on public.my_song_sections;
create trigger touch_updated_at before update on public.my_song_sections for each row execute function public.touch_updated_at();
