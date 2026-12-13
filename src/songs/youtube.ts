/** YouTube helpers: link parsing, searches and the IFrame Player API loader. */

const ID = /^[A-Za-z0-9_-]{11}$/;

/** The video id in a YouTube link (watch, youtu.be, shorts, embed, music, live), or a bare id. */
export function parseYouTube(input: string): { id: string; start?: number } | null {
  const text = input.trim();
  if (ID.test(text)) return { id: text };
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v');
    const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
    if (!id && m) id = m[1];
  }
  if (!id || !ID.test(id)) return null;
  const t = url.searchParams.get('t') ?? url.searchParams.get('start');
  const start = t ? parseTime(t) : undefined;
  return start ? { id, start } : { id };
}

/** "90", "1:30", "1m30s" → seconds. */
export function parseTime(t: string): number | undefined {
  const s = t.trim();
  if (/^\d+(\.\d+)?s?$/.test(s)) return parseFloat(s);
  const hms = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (hms && s) return (+(hms[1] ?? 0)) * 3600 + (+(hms[2] ?? 0)) * 60 + (+(hms[3] ?? 0));
  const parts = s.split(':').map(Number);
  if (parts.length >= 2 && parts.length <= 3 && parts.every((n) => Number.isFinite(n) && n >= 0)) return parts.reduce((a, n) => a * 60 + n, 0);
  return undefined;
}

export const formatTime = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

export function backingSearches(title: string, artist: string) {
  const who = artist && !/^(traditional|jam track)/i.test(artist) ? ` ${artist}` : '';
  const q = (extra: string) => `${title}${who} ${extra}`;
  return [
    { label: 'Instrumental', query: q('instrumental') },
    { label: 'Backing track for piano', query: q('backing track for piano') },
    { label: 'Karaoke', query: q('karaoke') },
  ].map((s) => ({ ...s, url: `https://www.youtube.com/results?search_query=${encodeURIComponent(s.query)}` }));
}

export const watchUrl = (id: string, start = 0) => `https://www.youtube.com/watch?v=${id}${start ? `&t=${Math.floor(start)}s` : ''}`;

// ---- IFrame Player API ----

export interface YTPlayer {
  playVideo(): void; pauseVideo(): void; seekTo(s: number, allowSeekAhead: boolean): void;
  setPlaybackRate(r: number): void; getAvailablePlaybackRates(): number[];
  getCurrentTime(): number; getDuration(): number; getPlayerState(): number;
  getVideoData?(): { title?: string };
  destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}
declare global { interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void } }

let apiPromise: Promise<YTNamespace> | null = null;
export function loadYouTubeApi(timeoutMs = 12000): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise<YTNamespace>((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT!); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => reject(new Error('YouTube could not be reached.'));
      document.head.appendChild(s);
      setTimeout(() => reject(new Error('YouTube took too long to load.')), timeoutMs);
    }).catch((e) => { apiPromise = null; throw e; });
  }
  return apiPromise;
}

/** Player error codes → plain messages. */
export function playerErrorMessage(code: number): string {
  if (code === 101 || code === 150 || code === 153) return 'The owner of this video doesn’t allow it to play inside other apps. Open it on YouTube, or pick another video.';
  if (code === 100) return 'This video is no longer available. Pick another one.';
  if (code === 2) return 'That link doesn’t point to a playable video.';
  return 'This video can’t be played here right now.';
}
