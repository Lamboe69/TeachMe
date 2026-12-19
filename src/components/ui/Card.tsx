import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/utils/cn';

export function Card({
  className,
  theme = 'dark',
  ...rest
}: HTMLAttributes<HTMLDivElement> & { theme?: 'dark' | 'light' }) {
  return (
    <div
      className={cn(
        // `min-w-0` lets the card shrink inside grids and flex rows, so long
        // words or truncated text can never push the layout wider than the
        // viewport on small screens.
        'min-w-0 rounded-card transition',
        theme === 'dark'
          ? 'glass text-white'
          : 'border border-ink-200/80 bg-white shadow-card',
        className,
      )}
      {...rest}
    />
  );
}

export function CardHeader({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('border-b border-white/[0.07] px-5 py-4', className)}
      {...rest}
    />
  );
}

export function CardTitle({
  className,
  as: As = 'h3',
  ...rest
}: HTMLAttributes<HTMLHeadingElement> & { as?: 'h1' | 'h2' | 'h3' | 'h4' }) {
  return <As className={cn('text-base font-semibold text-white', className)} {...rest} />;
}

export function CardDescription({ className, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mt-1 text-sm text-white/50', className)} {...rest} />;
}

export function CardBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 py-4', className)} {...rest} />;
}

export function CardFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 border-t border-white/[0.07] px-5 py-4',
        className,
      )}
      {...rest}
    />
  );
}

export function CardContent({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5', className)} {...rest} />;
}

export function StatCard({
  label,
  value,
  icon,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-white/55">{label}</p>
        {icon ? <span className="icon-tile icon-tile-volt h-9 w-9 rounded-xl">{icon}</span> : null}
      </div>
      <p className="num mt-3 font-display text-3xl font-bold tracking-tight text-white">{value}</p>
      {hint ? <p className="mt-1 text-xs text-white/45">{hint}</p> : null}
    </Card>
  );
}
