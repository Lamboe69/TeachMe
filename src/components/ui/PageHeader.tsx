import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/utils/cn';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  icon: Icon,
  variant = 'plain',
  theme = 'dark',
  className,
}: {
  /** Optional icon shown in a tile beside the title. */
  icon?: LucideIcon;
  /** `hero` renders the header inside the cobalt hero panel. */
  variant?: 'plain' | 'hero';
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  theme?: 'dark' | 'light';
  className?: string;
}) {
  const dark = theme === 'dark';
  if (dark && variant === 'hero') {
    return (
      <div className={cn('hero-panel px-6 py-7 sm:px-8 sm:py-9', className)}>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            {Icon ? (
              <span className="hidden h-14 w-14 shrink-0 place-items-center rounded-2xl border border-white/20 bg-white/10 text-volt-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] backdrop-blur sm:grid">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
            ) : null}
            <div className="min-w-0">
              {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
              <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{title}</h1>
              {description ? <div className="mt-2 max-w-2xl text-sm text-white/75 sm:text-base">{description}</div> : null}
            </div>
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
        </div>
      </div>
    );
  }
  return (
    <div
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-4">
        {Icon && dark ? (
          <span className="icon-tile icon-tile-cobalt mt-1 hidden h-12 w-12 sm:grid">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        ) : null}
        <div className="min-w-0">
        {eyebrow ? (
          <p
            className={cn(
              dark ? 'eyebrow' : 'text-xs font-bold uppercase tracking-wider text-brand-600',
            )}
          >
            {eyebrow}
          </p>
        ) : null}
        <h1
          className={cn(
            'mt-1.5 font-display text-2xl font-extrabold tracking-tight sm:text-4xl',
            dark ? 'text-white' : 'text-ink-900',
          )}
        >
          {title}
        </h1>
        {description ? (
          <div
            className={cn(
              'mt-2 max-w-2xl text-sm sm:text-base',
              dark ? 'text-white/55' : 'text-ink-600',
            )}
          >
            {description}
          </div>
        ) : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
