-- PianoByDuane: an optional backing-track video per song (an instrumental or karaoke version on YouTube).
alter table public.my_songs add column if not exists backing_youtube_id text;
alter table public.my_songs drop constraint if exists my_songs_backing_youtube_id_check;
alter table public.my_songs add constraint my_songs_backing_youtube_id_check check (backing_youtube_id ~ '^[A-Za-z0-9_-]{11}$');
