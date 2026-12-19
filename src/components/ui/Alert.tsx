import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { cn } from '@/utils/cn';

export type AlertTone = 'info' | 'success' | 'warning' | 'error';

const LIGHT_TONES: Record<AlertTone, { wrapper: string; icon: ReactNode }> = {
  info: {
    wrapper: 'border-brand-200 bg-brand-50 text-brand-900',
    icon: <Info className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />,
  },
  success: {
    wrapper: 'border-accent-200 bg-accent-50 text-accent-900',
    icon: <CheckCircle2 className="h-5 w-5 shrink-0 text-accent-600" aria-hidden="true" />,
  },
  warning: {
    wrapper: 'border-amber-200 bg-amber-50 text-amber-900',
    icon: <TriangleAlert className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />,
  },
  error: {
    wrapper: 'border-red-200 bg-red-50 text-red-900',
    icon: <AlertCircle className="h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />,
  },
};

const DARK_TONES: Record<AlertTone, { wrapper: string; icon: ReactNode }> = {
  info: {
    wrapper:
      'border-[rgba(95,143,255,0.3)] bg-[linear-gradient(135deg,rgba(21,88,201,0.18),rgba(21,88,201,0.05))] text-white/75',
    icon: (
      <span className="icon-tile icon-tile-cobalt h-8 w-8 rounded-lg">
        <Info className="h-4 w-4" aria-hidden="true" />
      </span>
    ),
  },
  success: {
    wrapper:
      'border-[rgba(52,211,153,0.3)] bg-[linear-gradient(135deg,rgba(16,185,129,0.14),rgba(16,185,129,0.03))] text-white/75',
    icon: (
      <span className="icon-tile icon-tile-emerald h-8 w-8 rounded-lg">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
      </span>
    ),
  },
  warning: {
    wrapper:
      'border-[rgba(251,191,36,0.3)] bg-[linear-gradient(135deg,rgba(251,191,36,0.12),rgba(251,191,36,0.03))] text-white/75',
    icon: (
      <span className="icon-tile icon-tile-amber h-8 w-8 rounded-lg">
        <TriangleAlert className="h-4 w-4" aria-hidden="true" />
      </span>
    ),
  },
  error: {
    wrapper:
      'border-[rgba(251,113,133,0.32)] bg-[linear-gradient(135deg,rgba(244,63,94,0.13),rgba(244,63,94,0.03))] text-white/75',
    icon: (
      <span className="icon-tile icon-tile-rose h-8 w-8 rounded-lg">
        <AlertCircle className="h-4 w-4" aria-hidden="true" />
      </span>
    ),
  },
};


export function Alert({
  tone = 'info',
  theme = 'dark',
  title,
  children,
  action,
  className,
}: {
  tone?: AlertTone;
  theme?: 'dark' | 'light';
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const dark = theme === 'dark';
  const style = (dark ? DARK_TONES : LIGHT_TONES)[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex gap-3 border p-4 text-sm',
        dark ? 'rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]' : 'rounded-xl',
        style.wrapper,
        className,
      )}
    >
      <span className={dark ? 'mt-px' : 'mt-0.5'}>{style.icon}</span>
      <div className={cn('min-w-0 flex-1', dark && title && 'pt-1')}>
        {title ? <p className={cn('font-semibold', dark && 'text-white')}>{title}</p> : null}
        {children ? <div className={cn(title && 'mt-1', 'leading-relaxed')}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
