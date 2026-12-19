import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type BadgeTone =
  | 'neutral'
  | 'brand'
  | 'accent'
  | 'pending'
  | 'accepted'
  | 'completed'
  | 'cancelled'
  | 'warning';

const LIGHT_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-ink-100 text-ink-700 ring-ink-200',
  brand: 'bg-brand-50 text-brand-800 ring-brand-200',
  accent: 'bg-accent-50 text-accent-800 ring-accent-200',
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  accepted: 'bg-brand-50 text-brand-800 ring-brand-200',
  completed: 'bg-accent-50 text-accent-800 ring-accent-200',
  cancelled: 'bg-ink-100 text-ink-600 ring-ink-200',
  warning: 'bg-red-50 text-red-700 ring-red-200',
};

const DARK_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-white/[0.06] text-white/70 ring-white/12',
  brand: 'bg-[rgba(21,88,201,0.22)] text-cobalt-200 ring-[rgba(95,143,255,0.4)]',
  accent: 'bg-[rgba(212,255,36,0.12)] text-volt-300 ring-[rgba(212,255,36,0.32)]',
  pending: 'bg-[rgba(251,191,36,0.12)] text-amber-200 ring-[rgba(251,191,36,0.35)]',
  accepted: 'bg-[rgba(21,88,201,0.22)] text-cobalt-200 ring-[rgba(95,143,255,0.4)]',
  completed: 'bg-[rgba(16,185,129,0.14)] text-emerald-300 ring-[rgba(52,211,153,0.35)]',
  cancelled: 'bg-[rgba(244,63,94,0.12)] text-rose-300 ring-[rgba(251,113,133,0.32)]',
  warning: 'bg-[rgba(244,63,94,0.12)] text-rose-300 ring-[rgba(251,113,133,0.32)]',
};

export function Badge({
  children,
  tone = 'neutral',
  theme = 'dark',
  className,
  icon,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  theme?: 'dark' | 'light';
  className?: string;
  icon?: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
        theme === 'dark' && 'shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm',
        (theme === 'dark' ? DARK_TONES : LIGHT_TONES)[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
