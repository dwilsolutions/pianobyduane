import { useState, type ReactNode } from 'react';
import { Trash2, X } from 'lucide-react';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <div className="py-6 text-sm text-muted" aria-live="polite">{label}</div>;
}

export function ErrorNote({ error }: { error: unknown }) {
  return <div role="alert" className="rounded-xl border border-danger/40 p-4 text-sm text-danger">{error instanceof Error ? error.message : 'Something went wrong.'}</div>;
}

export function Toast({ children }: { children: ReactNode }) {
  return <span role="status" className="text-sm text-good">{children}</span>;
}

export function ConfirmButton({ onConfirm, label = 'Delete', confirmLabel = 'Confirm delete', busy }: { onConfirm: () => void; label?: string; confirmLabel?: string; busy?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return <button type="button" onClick={() => setAsking(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm text-muted hover:text-danger" aria-label={label}><Trash2 size={16} aria-hidden />{label === 'Delete' ? '' : label}</button>;
  }
  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" disabled={busy} onClick={() => { onConfirm(); setAsking(false); }} className="min-h-11 rounded-lg bg-danger/15 px-3 text-sm font-semibold text-danger">{confirmLabel}</button>
      <button type="button" onClick={() => setAsking(false)} className="min-h-11 rounded-lg px-2 text-sm text-muted" aria-label="Cancel"><X size={16} aria-hidden /></button>
    </span>
  );
}
