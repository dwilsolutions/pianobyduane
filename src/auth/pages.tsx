import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Mail, Piano } from 'lucide-react';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { Button, Card } from '@/components/ui';
import { useAuth } from './AuthProvider';
import { guard, safeNext } from './guard';

const emailSchema = z.string().trim().email('Enter a valid email address.');

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-5">
      <Card className="flex w-full max-w-md flex-col gap-5 p-8">
        <div>
          <div className="flex items-center gap-3 font-display text-2xl font-bold"><Piano size={28} className="text-accent" aria-hidden />PianoByDuane</div>
          <div className="mt-1 text-sm text-muted">Hear it, understand it, play it, apply it.</div>
        </div>
        {children}
      </Card>
    </div>
  );
}

export function SignIn() {
  const { session, sendLink } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  if (session) return <Navigate to={next} replace />;
  if (!supabaseConfigured) return <Shell><p className="m-0 text-soft">Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY and rebuild.</p></Shell>;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    setError(null);
    setState('sending');
    try {
      await sendLink(parsed.data, next);
      setState('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the sign-in email.');
      setState('idle');
    }
  };

  if (state === 'sent') {
    return (
      <Shell>
        <div className="flex items-start gap-3">
          <Mail className="mt-1 shrink-0 text-accent" aria-hidden />
          <div>
            <div className="font-semibold">Check your email</div>
            <p className="m-0 mt-1 text-sm text-soft">A sign-in link was sent to <span className="text-ink">{email}</span>. Open it on any device to sign in. The link expires after one hour.</p>
          </div>
        </div>
        <button className="self-start text-sm text-accent" onClick={() => setState('idle')}>Use a different email</button>
      </Shell>
    );
  }

  return (
    <Shell>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label htmlFor="email" className="text-sm text-muted">Email address</label>
        <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
          className="min-h-12 rounded-xl border border-line bg-field px-4 text-base text-ink" placeholder="you@example.com" required />
        {error && <div role="alert" className="text-sm text-danger">{error}</div>}
        <Button type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}</Button>
        <p className="m-0 text-[13px] text-muted">No password. A new account is created the first time you sign in.</p>
      </form>
    </Shell>
  );
}

/** Landing page for the sign-in link. supabase-js reads the token from the URL; this page waits for the session. */
export function AuthCallback() {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const err = hash.get('error_description') ?? params.get('error_description');
    if (err) setError(err.replace(/\+/g, ' '));
  }, [params]);

  useEffect(() => {
    if (session) navigate(safeNext(params.get('next')), { replace: true });
  }, [session, navigate, params]);

  useEffect(() => {
    // If no session arrives shortly, the link was probably already used or has expired.
    const t = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session && !loading) setError((e) => e ?? 'This sign-in link is invalid or has expired.');
    }, 6000);
    return () => clearTimeout(t);
  }, [loading]);

  return (
    <Shell>
      {error ? (
        <>
          <div role="alert" className="text-soft">{error}</div>
          <Link to="/signin" className="text-accent">Request a new link</Link>
        </>
      ) : <div className="text-soft" aria-live="polite">Signing you in…</div>}
    </Shell>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const loc = useLocation();
  const g = guard(loading, Boolean(session), loc.pathname, loc.search);
  if (g.kind === 'wait') return <div className="flex min-h-screen items-center justify-center text-muted">Loading…</div>;
  if (g.kind === 'redirect') return <Navigate to={g.to} replace />;
  return <>{children}</>;
}
