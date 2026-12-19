import { Link } from 'react-router-dom';
import { asset } from '@/utils/asset';
import { cn } from '@/utils/cn';

/** Tutor UG logo mark, shared across the app. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-[0_0_20px_rgba(212,255,36,0.25)] ring-2 ring-volt-400/70',
        className,
      )}
    >
      <img src={asset('/img/logo.jpeg')} alt="" width={256} height={256} decoding="async" className="h-full w-full object-cover" />
    </span>
  );
}

/** Tutor UG wordmark + logo mark. */
export function Logo({
  className,
  variant = 'dark',
  to = '/',
}: {
  className?: string;
  variant?: 'dark' | 'light';
  to?: string | null;
}) {
  const content = (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className="h-11 w-11" />
      <span
        className={cn(
          'font-display text-xl font-extrabold tracking-tight',
          variant === 'light' ? 'text-ink-900' : 'text-white',
        )}
      >
        Tutor<span className={variant === 'light' ? 'text-brand-600' : 'text-volt-400'}>UG</span>
      </span>
    </span>
  );

  if (!to) {
    return content;
  }

  return (
    <Link to={to} className="rounded-lg text-white transition hover:opacity-90" aria-label="Tutor UG home">
      {content}
    </Link>
  );
}
