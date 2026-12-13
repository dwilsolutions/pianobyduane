import { useAuth } from '@/auth/AuthProvider';
import { useSettings } from '@/store/settings';
import { Button, Card, PageTitle, Segmented } from '@/components/ui';

export default function Settings() {
  const { session, signOut } = useAuth();
  const theme = useSettings((s) => s.theme);
  const set = useSettings((s) => s.set);
  return (
    <>
      <PageTitle>Settings</PageTitle>
      <Card className="flex flex-col gap-3 p-5">
        <div className="font-semibold">Appearance</div>
        <Segmented label="Theme" options={[{ id: 'dark', name: 'Dark' }, { id: 'light', name: 'Light' }]} value={theme} onChange={(t) => set({ theme: t })} />
      </Card>
      <Card className="flex flex-col items-start gap-3 p-5">
        <div className="font-semibold">Account</div>
        <div className="text-sm text-soft">Signed in as {session?.user.email}</div>
        <Button variant="ghost" onClick={() => signOut()}>Sign out</Button>
      </Card>
      <p className="m-0 text-[13px] text-muted">Piano sound: Salamander Grand Piano by Alexander Holm. Chord charts are drafted with the Claude API and checked by you.</p>
    </>
  );
}
