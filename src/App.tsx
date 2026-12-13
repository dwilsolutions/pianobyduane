import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Layout } from './components/Layout';
import { useSettings } from './store/settings';
import { AuthProvider } from './auth/AuthProvider';
import { AuthCallback, RequireAuth, SignIn } from './auth/pages';
import Songs from './pages/Songs';
import AddSong from './pages/AddSong';
import SongPage from './pages/SongPage';
import SongEditor from './pages/SongEditor';
import Settings from './pages/Settings';

/** Applies the theme; mirrored to localStorage so the next page load starts in the right theme. */
function ThemeSync() {
  const theme = useSettings((s) => s.theme);
  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light');
    try { localStorage.setItem('pge-theme', theme); } catch { /* storage unavailable */ }
  }, [theme]);
  return null;
}

export default function App() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true } } }));
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeSync />
        <Routes>
          <Route path="signin" element={<SignIn />} />
          <Route path="auth/callback" element={<AuthCallback />} />
          <Route element={<RequireAuth><Layout /></RequireAuth>}>
            <Route index element={<Songs />} />
            <Route path="songs/new" element={<AddSong />} />
            <Route path="songs/:id" element={<SongPage />} />
            <Route path="songs/:id/edit" element={<SongEditor />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AuthProvider>
    </QueryClientProvider>
  );
}
