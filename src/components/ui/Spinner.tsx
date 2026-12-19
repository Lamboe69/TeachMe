import { cn } from '@/utils/cn';

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex items-center gap-2', className)}>
      <svg
        className="h-5 w-5 animate-spin text-cobalt-400"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle
          className="opacity-20"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="text-volt-400"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          d="M12 2a10 10 0 0 1 10 10"
        />
      </svg>
      {label ? <span className="text-sm text-white/60">{label}</span> : null}
      <span className="sr-only">Loading</span>
    </span>
  );
}

/** Full-page / section loading state. */
export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-14 text-center">
      <span className="glass grid h-14 w-14 place-items-center rounded-2xl">
        <Spinner />
      </span>
      <p className="text-sm font-medium text-white/60">{label}</p>
    </div>
  );
}

/** Placeholder block used while content loads. */
export function Skeleton({
  className,
  theme = 'dark',
}: {
  className?: string;
  theme?: 'dark' | 'light';
}) {
  return (
    <div
      className={cn(
        'rounded-lg',
        theme === 'dark' ? 'shimmer bg-white/[0.04]' : 'animate-pulse bg-ink-200/70',
        className,
      )}
      aria-hidden="true"
    />
  );
}

/** Full-screen loader used while a page chunk is being downloaded. */
export function PageLoader() {
  return (
    <div className="app-ambient flex min-h-screen items-center justify-center">
      <span className="glass grid h-16 w-16 place-items-center rounded-2xl">
        <Spinner />
      </span>
      <span className="sr-only">Loading the page…</span>
    </div>
  );
}
