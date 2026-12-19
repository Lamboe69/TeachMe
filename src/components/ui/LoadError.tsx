import { AlertTriangle, RefreshCw } from 'lucide-react';
import { cn } from '@/utils/cn';
import type { AppError } from '@/utils/apiError';

/**
 * Shown when a data load fails, so an outage is never mistaken for "no data".
 */
export function LoadError({
  error,
  onRetry,
  title = 'We could not load this',
  className,
}: {
  error?: AppError | null;
  onRetry?: () => void;
  title?: string;
  className?: string;
}) {
  const message = error?.isNetworkError
    ? 'Check your internet connection and try again.'
    : error?.message || 'Something went wrong on our side. Please try again.';

  return (
    <div
      role="alert"
      className={cn(
        'glass flex flex-col items-center justify-center gap-3 px-6 py-10 text-center',
        'border-[rgba(251,113,133,0.28)] bg-[radial-gradient(28rem_12rem_at_50%_0%,rgba(244,63,94,0.12),transparent_70%)]',
        className,
      )}
    >
      <span className="icon-tile icon-tile-rose h-14 w-14 rounded-2xl">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </span>
      <div>
        <p className="font-display text-lg font-bold tracking-tight text-white">{title}</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/60">{message}</p>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-sm font-semibold text-white/85 transition hover:border-cobalt-400/70 hover:bg-[rgba(21,88,201,0.18)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </button>
      ) : null}
    </div>
  );
}
