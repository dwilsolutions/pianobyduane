import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Library, LogOut, Piano, Plus, Settings } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { onAudioStatus, type AudioStatus } from '@/audio/engine';
import { cx } from './ui';

const NAV = [
  { to: '/', label: 'My songs', icon: Library, end: true },
  { to: '/songs/new', label: 'Add a song', icon: Plus },
  { to: '/settings', label: 'Settings', icon: Settings },
] as const;

const AUDIO_LABEL: Record<AudioStatus, string> = {
  idle: 'Sound loads on first play',
  loading: 'Loading piano…',
  piano: 'Piano ready',
  synth: 'Synth sound (piano samples unavailable)',
};

export function Layout() {
  const [audio, setAudio] = useState<AudioStatus>('idle');
  const { session, signOut } = useAuth();
  useEffect(() => onAudioStatus(setAudio), []);

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <nav aria-label="Main" className="flex gap-1 overflow-x-auto border-b border-chip p-3 md:w-60 md:shrink-0 md:flex-col md:border-b-0 md:border-r md:px-3.5 md:py-6">
        <div className="hidden items-center gap-2.5 px-3.5 pb-5 font-display text-lg font-bold md:flex"><Piano size={22} className="text-accent" aria-hidden />PianoByDuane</div>
        {NAV.map(({ to, label, icon: Icon, ...rest }) => (
          <NavLink
            key={to}
            to={to}
            end={'end' in rest}
            className={({ isActive }) => cx(
              'flex min-h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-[10px] px-3.5 text-[15px] no-underline',
              isActive ? 'bg-surface2 text-ink' : 'text-muted hover:text-ink',
            )}
          >
            <Icon size={18} aria-hidden />
            <span>{label}</span>
          </NavLink>
        ))}
        <div className="mt-auto hidden flex-col gap-2 px-3.5 pt-6 text-xs text-muted md:flex">
          <span aria-live="polite">{AUDIO_LABEL[audio]}</span>
          <span className="truncate" title={session?.user.email}>{session?.user.email}</span>
          <button type="button" onClick={() => signOut()} className="inline-flex min-h-9 items-center gap-1.5 self-start text-muted hover:text-ink"><LogOut size={14} aria-hidden /> Sign out</button>
        </div>
      </nav>
      <main className="min-w-0 flex-1 px-5 py-6 md:px-10 md:py-8">
        <div className="mx-auto flex max-w-[1080px] flex-col gap-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
