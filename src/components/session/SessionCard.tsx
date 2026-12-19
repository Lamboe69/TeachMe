import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, MessageSquare, Wallet } from 'lucide-react';
import type { Session } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { SessionStatusBadge } from '@/components/session/SessionStatusBadge';
import { cn } from '@/utils/cn';
import { isPast } from '@/utils/sessionPermissions';
import { formatDayLabel, formatDuration, formatTime, formatUGX } from '@/utils/format';

/**
 * A calendar-style date block (weekday / day / month) used on session cards
 * and lists. `tone` tints it: upcoming sessions glow cobalt, past ones are muted.
 */
export function SessionDateBlock({
  value,
  tone = 'cobalt',
  className,
}: {
  value: string;
  tone?: 'cobalt' | 'muted';
  className?: string;
}) {
  const date = new Date(value);
  const valid = Number.isFinite(date.getTime());
  return (
    <div
      className={cn(
        'flex w-14 shrink-0 flex-col items-center overflow-hidden rounded-2xl border text-center',
        tone === 'cobalt'
          ? 'border-cobalt-400/35 bg-gradient-to-b from-cobalt-500/45 to-cobalt-900/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
          : 'border-white/10 bg-white/[0.04]',
        className,
      )}
      aria-hidden="true"
    >
      <span
        className={cn(
          'w-full py-0.5 text-[10px] font-bold uppercase tracking-wider',
          tone === 'cobalt' ? 'bg-white/10 text-cobalt-100' : 'bg-white/5 text-white/55',
        )}
      >
        {valid ? date.toLocaleDateString('en-GB', { weekday: 'short' }) : '—'}
      </span>
      <span className="num font-display text-xl font-extrabold leading-7 text-white">
        {valid ? date.getDate() : '?'}
      </span>
      <span className={cn('pb-1 text-[10px] font-semibold uppercase', tone === 'cobalt' ? 'text-cobalt-200' : 'text-white/50')}>
        {valid ? date.toLocaleDateString('en-GB', { month: 'short' }) : ''}
      </span>
    </div>
  );
}

/**
 * A session summary card.
 *
 * `perspective` controls whose details are shown:
 * - `student` shows the tutor (used on the student dashboard / sessions list)
 * - `tutor` shows the student (used on the tutor dashboard / sessions list)
 */
export function SessionCard({
  session,
  perspective,
  actions,
  className,
}: {
  session: Session;
  perspective: 'student' | 'tutor';
  actions?: ReactNode;
  className?: string;
}) {
  const other = perspective === 'student' ? session.tutor : session.student;
  const past = isPast(session);

  return (
    <article
      data-testid="session-card"
      className={cn('glass glass-hover min-w-0 p-5 sm:p-6', className)}
    >
      <div className="flex items-start gap-4">
        <SessionDateBlock value={session.scheduledAt} tone={past ? 'muted' : 'cobalt'} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={other.fullName} src={other.avatarUrl} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  <span className="sr-only">{perspective === 'student' ? 'Tutor' : 'Student'}: </span>
                  {other.fullName}
                </p>
                <p className="text-xs text-white/50">{perspective === 'student' ? 'Tutor' : 'Student'}</p>
              </div>
            </div>
            <SessionStatusBadge status={session.status} />
          </div>

          <p className="mt-3 font-display text-lg font-bold tracking-tight text-white">{session.subject}</p>

          <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <div className="flex items-center gap-1.5">
              <Clock className="h-4 w-4 shrink-0 text-cobalt-300" aria-hidden="true" />
              <dt className="sr-only">Date and time</dt>
              <dd className="text-white/80">
                {formatDayLabel(session.scheduledAt)} · {formatTime(session.scheduledAt)}
                <span className="text-white/50"> · {formatDuration(session.durationMinutes)}</span>
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <Wallet className="h-4 w-4 shrink-0 text-volt-400" aria-hidden="true" />
              <dt className="sr-only">Fee</dt>
              <dd className="num font-semibold text-white">{formatUGX(session.fee)}</dd>
            </div>
          </dl>
        </div>
      </div>

      {session.message ? (
        <p className="mt-4 flex gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3 text-sm text-white/65">
          <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-white/40" aria-hidden="true" />
          <span className="min-w-0 break-words">{session.message}</span>
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
        <Link
          to={`/sessions/${session.id}`}
          className="group inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-cobalt-200 transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400"
        >
          View session details
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </article>
  );
}
