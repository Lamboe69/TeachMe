import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export function EmptyState({
  icon,
  title,
  description,
  action,
  theme = 'dark',
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  theme?: 'dark' | 'light';
  className?: string;
}) {
  const dark = theme === 'dark';
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 px-6 py-12 text-center',
        dark
          ? 'glass overflow-hidden bg-[radial-gradient(30rem_14rem_at_50%_0%,rgba(21,88,201,0.18),transparent_70%)]'
          : 'rounded-card border border-dashed border-ink-300 bg-white',
        className,
      )}
    >
      {icon ? (
        dark ? (
          <div className="relative mb-1">
            <div
              className="absolute inset-0 -z-10 scale-150 rounded-full bg-[rgba(95,143,255,0.25)] blur-2xl"
              aria-hidden="true"
            />
            <div className="icon-tile icon-tile-cobalt h-20 w-20 rounded-[1.4rem] [&_svg]:h-9 [&_svg]:w-9">
              {icon}
            </div>
          </div>
        ) : (
          <div className="text-ink-400">{icon}</div>
        )
      ) : null}
      <div>
        <p
          className={cn(
            dark ? 'font-display text-lg font-bold tracking-tight text-white' : 'text-base font-semibold text-ink-800',
          )}
        >
          {title}
        </p>
        {description ? (
          <p
            className={cn(
              'mx-auto mt-1 max-w-md text-sm',
              dark ? 'text-white/60' : 'text-ink-500',
            )}
          >
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className={dark ? 'mt-2' : undefined}>{action}</div> : null}
    </div>
  );
}
