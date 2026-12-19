import { CalendarCheck, CheckCircle2, CircleHelp, Hourglass, ShieldAlert, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { SessionStatus } from '@/types';
import { cn } from '@/utils/cn';
import { SESSION_STATUS_META } from '@/utils/sessionPermissions';

/** Icon + colour per status, so status never relies on colour alone. */
const STATUS_LOOK: Record<SessionStatus, { icon: LucideIcon; className: string }> = {
  REQUESTED: {
    icon: Hourglass,
    className: 'border-amber-300/30 bg-amber-400/10 text-amber-200',
  },
  ACCEPTED: {
    icon: CalendarCheck,
    className: 'border-cobalt-400/40 bg-cobalt-500/20 text-cobalt-200',
  },
  COMPLETED: {
    icon: CheckCircle2,
    className: 'border-emerald-300/30 bg-emerald-400/10 text-emerald-200',
  },
  CANCELLED: {
    icon: XCircle,
    className: 'border-rose-300/30 bg-rose-400/10 text-rose-200',
  },
  REJECTED: {
    icon: XCircle,
    className: 'border-rose-300/30 bg-rose-400/10 text-rose-200',
  },
  DISPUTED: {
    icon: ShieldAlert,
    className: 'border-amber-300/30 bg-amber-400/10 text-amber-200',
  },
  UNKNOWN: {
    icon: CircleHelp,
    className: 'border-white/10 bg-white/5 text-white/65',
  },
};

export function SessionStatusBadge({
  status,
  className,
}: {
  status: SessionStatus;
  className?: string;
}) {
  const meta = SESSION_STATUS_META[status] ?? SESSION_STATUS_META.UNKNOWN;
  const look = STATUS_LOOK[status] ?? STATUS_LOOK.UNKNOWN;
  const Icon = look.icon;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold',
        look.className,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {meta.label}
    </span>
  );
}
