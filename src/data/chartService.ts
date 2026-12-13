/** Calls to the app's own API (Netlify Edge Function), signed with the user's session. */
import { supabase } from '@/lib/supabase';
import { createDraftStream, normalizeDraft, type Draft, type DraftProgress } from '@/songs/sections';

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

export type DraftStatus = DraftProgress & { stage: 'memory' | 'searching' };

async function draftOnce(title: string, artist: string, search: boolean, onProgress: (p: DraftProgress) => void, signal?: AbortSignal): Promise<Draft> {
  const r = await fetch('/api/draft', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ title, artist, search }), signal });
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

/**
 * Drafts a chart from the model's own knowledge; if it doesn't know the song,
 * tries again letting it search the web for existing chord charts.
 */
export async function draftChart(title: string, artist: string, onStatus: (s: DraftStatus) => void, signal?: AbortSignal): Promise<Draft> {
  const first = await draftOnce(title, artist, false, (p) => onStatus({ ...p, stage: 'memory' }), signal);
  if (first.found) return first;
  onStatus({ sections: [], chars: 0, searches: [], pages: 0, stage: 'searching' });
  return draftOnce(title, artist, true, (p) => onStatus({ ...p, stage: 'searching' }), signal);
}
