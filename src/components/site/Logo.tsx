import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('h-9 w-9', className)} aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#071410" />
      <circle cx="32" cy="32" r="19" fill="none" stroke="#22c55e" strokeWidth="3" />
      <path
        d="M22 17c6 4 14 4 20 0"
        fill="none"
        stroke="#4ade80"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M22 47c6-4 14-4 20 0"
        fill="none"
        stroke="#4ade80"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="32" cy="32" r="5" fill="#4ade80" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <LogoMark />
      {!compact && (
        <span className="leading-none">
          <span className="block font-display text-lg font-extrabold tracking-tight text-white">
            GULLY TURF <span className="text-turf-bright">GKL</span>
          </span>
          <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.28em] text-turf-neon/70">
            Play. Practice. Perform.
          </span>
        </span>
      )}
    </span>
  );
}
