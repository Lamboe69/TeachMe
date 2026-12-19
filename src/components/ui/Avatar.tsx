import { cn } from '@/utils/cn';
import { getInitials } from '@/utils/format';
import { avatarGradient } from '@/utils/avatarGradient';

const SIZES = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-12 w-12 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
};

export function Avatar({
  name,
  src,
  size = 'md',
  theme = 'dark',
  className,
}: {
  name: string;
  src?: string | null;
  size?: keyof typeof SIZES;
  theme?: 'dark' | 'light';
  className?: string;
}) {
  const dark = theme === 'dark';
  const dimension = SIZES[size];

  if (src) {
    return (
      <img
        src={src}
        alt=""
        className={cn(
          'shrink-0 rounded-full object-cover ring-1',
          dark ? 'ring-[rgba(21,88,201,0.5)]' : 'ring-ink-200',
          dimension,
          className,
        )}
        loading="lazy"
      />
    );
  }

  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-bold tracking-wide',
        dark
          ? 'text-white ring-2 ring-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_8px_20px_-10px_rgba(0,0,0,0.8)]'
          : 'bg-brand-100 text-brand-800 ring-1 ring-brand-200',
        dimension,
        className,
      )}
      style={dark ? { background: avatarGradient(name || '?') } : undefined}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}
