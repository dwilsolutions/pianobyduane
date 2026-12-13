/** Calls to the app's own API (Netlify Edge Function), signed with the user's session. */
import { supabase } from '@/lib/supabase';
import { createDraftStream, normalizeDraft, type Draft } from '@/songs/sections';

async function authHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in again to continue.');
  return { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
}

async function failure(r: Response): Promise<Error> {
  const body = await r.json().catch(() => null) as { error?: string } | null;
  if (r.status === 404 && !body) return new Error('The chart service isn’t deployed yet. Deploy from GitHub so the function goes live.');
  return new Error(body?.error ?? `The chart service returned ${r.status}.`);
}

export interface Identified { youtube_id: string; video_title: string; channel: string; title: string; artist: string; is_song: boolean }

export async function identifyVideo(url: string): Promise<Identified> {
  const r = await fetch('/api/identify', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ url }) });
  if (!r.ok) throw await failure(r);
  return r.json();
}

/** Streams a chart draft. onProgress gets the section names found so far. */
export async function draftChart(title: string, artist: string, onProgress: (sections: string[], chars: number) => void, signal?: AbortSignal): Promise<Draft> {
  const r = await fetch('/api/draft', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ title, artist }), signal });
  if (!r.ok || !r.body) throw await failure(r);
  const stream = createDraftStream(onProgress);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    stream.push(value);
  }
  return normalizeDraft(stream.result());
}
