import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-2xl border border-turf-line bg-turf-card/70 p-5', className)}>
      {children}
    </div>
  );
}

export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-white/50">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'green',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  tone?: 'green' | 'amber' | 'rose' | 'slate' | 'white';
}) {
  const tones: Record<string, string> = {
    green: 'from-turf-green/20 to-transparent text-turf-bright',
    amber: 'from-amber-400/20 to-transparent text-amber-300',
    rose: 'from-rose-400/20 to-transparent text-rose-300',
    slate: 'from-slate-400/20 to-transparent text-slate-300',
    white: 'from-white/15 to-transparent text-white',
  };
  return (
    <div className="rounded-2xl border border-turf-line bg-turf-card/70 p-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">{label}</span>
        {Icon && <span className={cn('rounded-lg bg-gradient-to-br p-2', tones[tone])}>{Icon}</span>}
      </div>
      <p className="mt-3 font-display text-3xl font-extrabold text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-white/45">{hint}</p>}
    </div>
  );
}

export function Badge({ status }: { status: string }) {
  const map: Record<string, string> = {
    PENDING: 'badge-pending',
    CONFIRMED: 'badge-confirmed',
    REJECTED: 'badge-rejected',
    CANCELLED: 'badge-cancelled',
    EXPIRED: 'badge-expired',
    PAID: 'badge-paid',
    FAILED: 'badge-failed',
    REFUNDED: 'badge-failed',
    sent: 'badge-confirmed',
    delivered: 'badge-confirmed',
    simulated: 'badge-pending',
    failed: 'badge-rejected',
  };
  return <span className={cn('badge', map[status] ?? 'badge-cancelled')}>{status}</span>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-white/40">{hint}</p>}
    </div>
  );
}

export const inputCls =
  'w-full rounded-xl border border-turf-line bg-black/50 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-turf-green/70 focus:ring-2 focus:ring-turf-green/20';

export function Btn({
  children,
  variant = 'primary',
  size = 'md',
  className,
  ...rest
}: {
  children: ReactNode;
  variant?: 'primary' | 'ghost' | 'danger' | 'subtle';
  size?: 'sm' | 'md';
  className?: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        size === 'sm' ? 'px-3.5 py-2 text-xs' : 'px-5 py-2.5 text-sm',
        variant === 'primary' && 'btn bg-turf-green text-black hover:bg-turf-bright shadow-glow-sm',
        variant === 'ghost' && 'btn border border-turf-line bg-white/[0.03] text-white hover:border-turf-green/60 hover:bg-turf-green/10',
        variant === 'danger' && 'btn border border-rose-400/40 bg-rose-400/10 text-rose-200 hover:bg-rose-400/20',
        variant === 'subtle' && 'btn bg-turf-green/10 text-turf-bright hover:bg-turf-green/20',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Empty({ message, icon }: { message: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-turf-line py-12 text-center">
      <span className="text-white/25">{icon}</span>
      <p className="text-sm text-white/45">{message}</p>
    </div>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-sm text-white/50">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-turf-green border-t-transparent" />
      {label}
    </div>
  );
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: string; label: string; icon?: ReactNode }>;
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-turf-line bg-black/40 p-1.5">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            'flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition',
            active === tab.id
              ? 'bg-turf-green text-black'
              : 'text-white/55 hover:bg-turf-green/10 hover:text-white',
          )}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3">
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 rounded-full border transition',
          checked ? 'border-turf-green bg-turf-green/30' : 'border-turf-line bg-black/50',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white transition-all',
            checked ? 'left-[22px] bg-turf-bright' : 'left-0.5',
          )}
        />
      </button>
      {label && <span className="text-sm text-white/70">{label}</span>}
    </label>
  );
}
