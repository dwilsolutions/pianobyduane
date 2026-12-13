// PianoByDuane API (Netlify Edge Function).
//   POST /api/identify  { url }            → which song a YouTube link is
//   POST /api/draft     { title, artist }  → streams a chord-chart draft (Server-Sent Events)
// The Claude API key stays here (environment variable ANTHROPIC_API_KEY); the browser never sees it.
// Only signed-in users of this app can call it. Optional: ALLOWED_EMAILS="a@x.com,b@y.com" limits it further.

declare const Netlify: { env: { get(name: string): string | undefined } };

// Public values (the same ones the web app uses).
const SUPABASE_URL = 'https://dwpwzruffnlsuhcaxbik.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Bt6l0uPKd0jg_WCR1d_5Mg_3tSWb9gC';
const FAST_MODEL = 'claude-haiku-5-5';
const CHART_MODEL = 'claude-sonnet-5-5';
// Tried in order if a model is refused or overloaded.
const CHART_FALLBACKS = ['claude-opus-5-5', FAST_MODEL];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

async function signedInEmail(req: Request): Promise<string | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const u = await r.json() as { email?: string };
  return u.email ?? '';
}

function videoId(input: string): string | null {
  const t = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(t)) return t;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com') id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/)?.[1] ?? null;
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

function claude(body: Record<string, unknown>) {
  const key = Netlify.env.get('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set in Netlify.');
  return fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** The Claude API's own explanation of a failed request, logged for Netlify's function logs. */
async function apiError(r: Response, what: string): Promise<string> {
  const text = await r.text().catch(() => '');
  let message = '';
  try { message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? ''; } catch { message = text.slice(0, 200); }
  console.error(`[${what}] Claude API ${r.status}: ${text.slice(0, 500)}`);
  return `The Claude API refused the request (${r.status})${message ? `: ${message}` : '.'}`;
}

async function identify(url: string) {
  const id = videoId(url);
  if (!id) return json({ error: 'That doesn’t look like a YouTube video link.' }, 400);
  const o = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
  if (!o.ok) return json({ error: 'YouTube couldn’t find that video. It may be private or removed.' }, 404);
  const meta = await o.json() as { title?: string; author_name?: string };
  const r = await claude({
    model: FAST_MODEL,
    max_tokens: 300,
    tools: [{
      name: 'song',
      description: 'The song this YouTube video is of.',
      input_schema: { type: 'object', properties: {
        title: { type: 'string', description: 'Song title only, without "(Official Video)", "Lyrics" and similar.' },
        artist: { type: 'string', description: 'Original artist. Empty if unknown.' },
        is_song: { type: 'boolean', description: 'False if this is clearly not a song (a lesson, vlog or podcast).' },
      }, required: ['title', 'artist', 'is_song'] },
    }],
    tool_choice: { type: 'tool', name: 'song' },
    messages: [{ role: 'user', content: `YouTube video title: ${meta.title ?? ''}\nChannel: ${meta.author_name ?? ''}\nWhich song is this? For covers, tutorials or backing tracks, give the original song and artist.` }],
  });
  if (!r.ok) return json({ error: await apiError(r, 'identify') }, 502);
  const out = await r.json() as { content?: { type: string; input?: { title?: string; artist?: string; is_song?: boolean } }[] };
  const song = out.content?.find((c) => c.type === 'tool_use')?.input ?? {};
  return json({ youtube_id: id, video_title: meta.title ?? '', channel: meta.author_name ?? '', title: song.title ?? meta.title ?? '', artist: song.artist ?? '', is_song: song.is_song ?? true });
}

const CHART_PROMPT = (title: string, artist: string) => `Write a chord chart for "${title}"${artist ? ` by ${artist}` : ''}, as played on the original recording. It is for an experienced pianist who will check it by ear against the recording and then study the harmony section by section.

Rules:
- Use standard chord symbols with # and b (C, Am7, F#m7b5, Bbmaj7, G7sus4, D/F#, Ebdim7). Spell chords to suit the key.
- One entry per bar. If the chord changes within a bar, list the chords in the bar separated by spaces (two chords = two beats each in 4/4). Use "." to hold a chord for an extra beat when the split is uneven ("C . . G" = three beats of C then one of G). Use "N.C." for no chord.
- Give each distinct section once (Intro, Verse, Pre-Chorus, Chorus, Bridge, Solo, Outro and so on). If two verses have different chords, name them Verse 1 and Verse 2.
- "form" lists the section names in the order they are played, including repeats.
- Put a bar number (counting from 1 within its section) in unsure_bars whenever you are not confident about that bar. Be honest: the player relies on this to know where to listen carefully.
- Do not include any lyrics.
- If you do not know this song well enough to chart it, set found to false and return no sections rather than guessing.`;

const SEARCH_PROMPT = (title: string, artist: string) => `${CHART_PROMPT(title, artist)}

You may not know this song from memory, so first use web search to find existing chord charts of it (chord and tab sites; worship and gospel chord sites for church music). Read two or three. Prefer charts that match the original recording, and note its key. Take only the chords and the song structure from them; never copy lyrics into your answer. Then call chord_chart exactly once. Mark bars where your sources disagree as unsure. Set found to false only if you could not find a usable chart.`;

const CHART_TOOL = {
      name: 'chord_chart',
      description: 'A chord chart of the song, section by section.',
      input_schema: { type: 'object', properties: {
        found: { type: 'boolean' },
        key: { type: 'string', description: 'Main key, e.g. "Eb" or "F#m".' },
        bpm: { type: 'integer' },
        beats_per_bar: { type: 'integer', enum: [2, 3, 4, 6] },
        sections: { type: 'array', items: { type: 'object', properties: {
          name: { type: 'string' },
          bars: { type: 'array', items: { type: 'string' }, description: 'One string per bar, e.g. "Am7" or "F G".' },
          unsure_bars: { type: 'array', items: { type: 'integer' } },
        }, required: ['name', 'bars', 'unsure_bars'] } },
        form: { type: 'array', items: { type: 'string' } },
        note: { type: 'string', description: 'One short line for the player, e.g. capo, tuning or a key change. Empty if none.' },
      }, required: ['found', 'key', 'bpm', 'beats_per_bar', 'sections', 'form', 'note'] },
    };

async function draft(title: string, artist: string, search: boolean) {
  if (!title.trim()) return json({ error: 'Give the song a title.' }, 400);
  const request = (model: string) => claude({
    model,
    max_tokens: 6000,
    stream: true,
    tools: [CHART_TOOL],
    tool_choice: { type: 'tool', name: 'chord_chart' },
    messages: [{ role: 'user', content: CHART_PROMPT(title.trim().slice(0, 200), artist.trim().slice(0, 200)) }],
  });
  if (search) return searchDraft(title.trim().slice(0, 200), artist.trim().slice(0, 200));
  let lastError = '';
  for (const model of [CHART_MODEL, ...CHART_FALLBACKS]) {
    const r = await request(model);
    if (r.ok && r.body) return new Response(r.body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
    lastError = await apiError(r, `draft ${model}`);
    // Try the next model when this one is refused, missing or overloaded; other errors won't change.
    if (![400, 404, 429, 500, 529].includes(r.status)) break;
  }
  return json({ error: lastError }, 502);
}

/** Same chart tool, but Claude may search the web first; the chart tool is then called once. */
async function searchDraft(title: string, artist: string) {
  let lastError = '';
  for (const model of [CHART_MODEL, ...CHART_FALLBACKS]) {
    const r = await claude({
      model,
      max_tokens: 8000,
      stream: true,
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }, CHART_TOOL],
      tool_choice: { type: 'auto' },
      messages: [{ role: 'user', content: SEARCH_PROMPT(title, artist) }],
    });
    if (r.ok && r.body) return new Response(r.body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
    lastError = await apiError(r, `search-draft ${model}`);
    if (/web search/i.test(lastError) && /not enabled|disabled/i.test(lastError)) {
      return json({ error: 'Web search is switched off for your Claude API organisation. Turn it on in the Claude Console (Settings → Privacy) to let the app look songs up.' }, 502);
    }
    if (![400, 404, 429, 500, 529].includes(r.status)) break;
  }
  return json({ error: lastError }, 502);
}

export default async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const email = await signedInEmail(req);
  if (email === null) return json({ error: 'Sign in again to continue.' }, 401);
  const allowed = (Netlify.env.get('ALLOWED_EMAILS') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (allowed.length && !allowed.includes(email.toLowerCase())) return json({ error: 'This account can’t use the chart service.' }, 403);
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const path = new URL(req.url).pathname;
  try {
    if (path === '/api/identify') return await identify(String(body.url ?? ''));
    if (path === '/api/draft') return await draft(String(body.title ?? ''), String(body.artist ?? ''), body.search === true || (body.search as unknown) === 'true');
    return json({ error: 'Not found.' }, 404);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Something went wrong.' }, 500);
  }
};

export const config = { path: ['/api/identify', '/api/draft'] };
