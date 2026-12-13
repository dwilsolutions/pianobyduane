import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ');

type Variant = 'primary' | 'ghost' | 'light';

export function Button({ variant = 'primary', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...p}
      className={cx(
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 font-semibold transition disabled:opacity-50',
        variant === 'primary' && 'bg-accent text-onaccent hover:bg-accent2',
        variant === 'ghost' && 'border border-edge font-medium text-ink hover:bg-surface2',
        variant === 'light' && 'bg-ink text-bg hover:bg-white',
        className,
      )}
    />
  );
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode; 'data-testid'?: string }) {
  return <div className={cx('rounded-2xl border border-line bg-surface', className)} {...rest}>{children}</div>;
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex h-7 items-center rounded-full bg-chip px-3 text-[13px] text-soft', className)}>{children}</span>;
}

export function Pill({ on, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean }) {
  return (
    <button
      {...p}
      aria-pressed={on}
      className={cx(
        'min-h-11 min-w-12 rounded-[10px] border px-3.5 text-[15px] transition',
        on ? 'border-ink bg-ink font-semibold text-bg' : 'border-line bg-field text-soft hover:text-ink',
        className,
      )}
    />
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { id: T; name: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 self-start rounded-2xl border border-line bg-surface p-1">
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={o.id === value}
          onClick={() => onChange(o.id)}
          className={cx('min-h-11 rounded-[10px] px-4 text-[15px]', o.id === value ? 'bg-ink font-semibold text-bg' : 'text-muted hover:text-ink')}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] text-muted">
      {label}
      {children}
    </label>
  );
}

export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx('min-h-11 rounded-[10px] border border-line bg-field px-3 text-[15px] text-ink', p.className)} />;
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('text-[13px] uppercase tracking-[0.08em] text-muted', className)}>{children}</div>;
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="m-0 font-display text-3xl font-semibold md:text-[34px]">{children}</h1>;
}
