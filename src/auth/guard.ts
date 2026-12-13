/** Pure routing decision for protected pages; kept separate from React so it can be unit-tested. */
export type GuardResult = { kind: 'wait' } | { kind: 'allow' } | { kind: 'redirect'; to: string };

export const PUBLIC_PATHS = ['/signin', '/auth/callback'];

export function guard(loading: boolean, signedIn: boolean, path: string, search = ''): GuardResult {
  if (PUBLIC_PATHS.includes(path)) return { kind: 'allow' };
  if (loading) return { kind: 'wait' };
  if (signedIn) return { kind: 'allow' };
  const next = path === '/' ? '' : `?next=${encodeURIComponent(path + search)}`;
  return { kind: 'redirect', to: `/signin${next}` };
}

/** Only allow same-site relative paths after sign-in (prevents open redirects). */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/';
  return next;
}

/** The URL a sign-in email should return to, for the current site (local dev or Netlify). */
export function callbackUrl(origin: string, next: string): string {
  const n = safeNext(next);
  return `${origin}/auth/callback${n === '/' ? '' : `?next=${encodeURIComponent(n)}`}`;
}
