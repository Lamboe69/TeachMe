import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Hourglass,
  ListChecks,
  Lock,
  MapPin,
  MessageSquare,
  NotebookPen,
  Phone,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Undo2,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { AppShell } from '@/components/layout/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SessionActions } from '@/components/session/SessionActions';
import { DisputeButton } from '@/components/session/DisputeButton';
import { SessionChat } from '@/components/session/SessionChat';
import { SessionStatusBadge } from '@/components/session/SessionStatusBadge';
import { StarRating } from '@/components/ui/StarRating';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useAuth } from '@/context/AuthContext';
import { services } from '@/services';
import {
  formatDateTime,
  formatDuration,
  formatTime,
  formatUGX,
} from '@/utils/format';
import { getSessionActions } from '@/utils/sessionPermissions';
import type { Session } from '@/types';

type StepState = 'done' | 'current' | 'upcoming' | 'stopped' | 'review';

interface Step {
  label: string;
  icon: LucideIcon;
  state: StepState;
}

const STEP_LOOK: Record<StepState, { tile: string; caption: string }> = {
  done: { tile: 'icon-tile-emerald', caption: 'Done' },
  current: { tile: 'icon-tile-volt ring-2 ring-volt-400/40', caption: 'Current step' },
  upcoming: { tile: 'bg-white/[0.04] text-white/40', caption: 'Next' },
  stopped: { tile: 'icon-tile-rose', caption: 'Ended here' },
  review: { tile: 'icon-tile-amber ring-2 ring-amber-300/40', caption: 'In progress' },
};

/** Requested → Confirmed → Completed, with cancelled / declined / disputed branches. */
function buildSteps(session: Session): Step[] {
  const requested: Step = { label: 'Requested', icon: Send, state: 'done' };
  switch (session.status) {
    case 'REQUESTED':
      return [
        { ...requested, state: 'current' },
        { label: 'Confirmed', icon: CalendarCheck, state: 'upcoming' },
        { label: 'Completed', icon: CheckCircle2, state: 'upcoming' },
      ];
    case 'ACCEPTED':
      return [
        requested,
        { label: 'Confirmed', icon: CalendarCheck, state: 'current' },
        { label: 'Completed', icon: CheckCircle2, state: 'upcoming' },
      ];
    case 'COMPLETED':
      return [
        requested,
        { label: 'Confirmed', icon: CalendarCheck, state: 'done' },
        { label: 'Completed', icon: CheckCircle2, state: 'done' },
      ];
    case 'REJECTED':
      return [requested, { label: 'Declined', icon: XCircle, state: 'stopped' }];
    case 'CANCELLED':
      return [requested, { label: 'Cancelled', icon: XCircle, state: 'stopped' }];
    case 'DISPUTED':
      return [
        requested,
        { label: 'Confirmed', icon: CalendarCheck, state: 'done' },
        { label: 'Under review', icon: ShieldAlert, state: 'review' },
      ];
    default:
      return [requested];
  }
}

/** Where the money is right now, in plain words. */
function escrowState(session: Session): { label: string; hint: string; icon: LucideIcon; className: string } {
  switch (session.status) {
    case 'REQUESTED':
    case 'ACCEPTED':
      return {
        label: 'Held in escrow',
        hint: 'Paid and held safely by TutorUG until both of you confirm the session.',
        icon: Lock,
        className: 'border-cobalt-300/40 bg-cobalt-500/25 text-cobalt-100',
      };
    case 'COMPLETED':
      return {
        label: 'Released',
        hint: 'Both parties confirmed, so the fee has been paid out to the tutor.',
        icon: CheckCircle2,
        className: 'border-emerald-300/30 bg-emerald-400/10 text-emerald-200',
      };
    case 'DISPUTED':
      return {
        label: 'Paused',
        hint: 'Payout is paused in escrow while the Tutor UG team reviews the report.',
        icon: ShieldAlert,
        className: 'border-amber-300/30 bg-amber-400/10 text-amber-200',
      };
    case 'CANCELLED':
    case 'REJECTED':
      return {
        label: 'Refunded',
        hint: 'Any refund due has been returned to the student’s wallet.',
        icon: Undo2,
        className: 'border-white/15 bg-white/5 text-white/75',
      };
    default:
      return { label: 'Unknown', hint: '', icon: Wallet, className: 'border-white/15 bg-white/5 text-white/70' };
  }
}

export function SessionDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const { data: session, error, loading, reload, setData } = useAsyncData(
    () => services.sessions.get(id),
    [id],
  );

  if (loading) {
    return (
      <AppShell title="Session">
        <div aria-busy="true" aria-label="Loading session">
          <div className="shimmer h-4 w-32 rounded-lg" />
          <div className="shimmer mt-6 h-48 w-full rounded-3xl" />
          <div className="shimmer mt-4 h-20 w-full rounded-[1.25rem]" />
          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="shimmer h-72 rounded-[1.25rem]" />
            <div className="shimmer h-72 rounded-[1.25rem]" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell title="Session">
      <div className="mx-auto max-w-3xl">
        <Alert
          tone={error.isForbidden ? 'warning' : 'error'}
          title={
            error.isForbidden
              ? 'You do not have access to this session'
              : error.isNotFound
                ? 'Session not found'
                : 'We could not load this session'
          }
          action={
            <Button variant="outline" size="sm" onClick={reload}>
              Try again
            </Button>
          }
        >
          {error.message}
        </Alert>
        <div className="mt-6">
          <ButtonLink to="/sessions" variant="ghost" leftIcon={ArrowLeft}>
            Back to my sessions
          </ButtonLink>
        </div>
      </div>
      </AppShell>
    );
  }

  if (!session) return null;

  const actions = getSessionActions(session, user);
  const isTutor = session.tutor.id === user?.id;
  const counterpart = isTutor ? session.student : session.tutor;
  const myConfirmed = isTutor ? !!session.tutorConfirmedAt : !!session.studentConfirmedAt;
  const otherConfirmed = isTutor ? !!session.studentConfirmedAt : !!session.tutorConfirmedAt;

  const me = isTutor ? session.tutor : session.student;
  const steps = buildSteps(session);
  const escrow = escrowState(session);
  const meetingPlace = isTutor ? session.tutor.location ?? 'Agreed with the student' : 'Agreed with your tutor';

  return (
    <AppShell title="Session">
      <nav aria-label="Breadcrumb" className="mb-5">
        <Link
          to="/sessions"
          className="group inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-white/60 transition hover:text-white"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
          Back to my sessions
        </Link>
      </nav>

      {/* ── Header ───────────────────────────────────────────────── */}
      <section className="hero-panel p-6 sm:p-8" aria-labelledby="session-title">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="flex shrink-0 -space-x-4" aria-hidden="true">
              <Avatar name={counterpart.fullName} src={counterpart.avatarUrl} size="lg" className="ring-4 ring-cobalt-700" />
              <Avatar name={me.fullName} src={me.avatarUrl} size="lg" className="ring-4 ring-cobalt-700" />
            </div>
            <div className="min-w-0">
              <p className="eyebrow">Tutoring session</p>
              <h1 id="session-title" className="mt-2 font-display text-2xl font-extrabold tracking-tight text-white [overflow-wrap:anywhere] sm:text-4xl">
                {session.subject}
              </h1>
              <p className="mt-1 text-sm text-white/70">
                With your {isTutor ? 'student' : 'tutor'}{' '}
                <span className="font-semibold text-white">{counterpart.fullName}</span>
              </p>
            </div>
          </div>
          <SessionStatusBadge status={session.status} className="self-start px-3 py-1.5 text-sm md:self-center" />
        </div>

        <dl className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { icon: CalendarClock, label: 'Scheduled for', value: formatDateTime(session.scheduledAt) },
            { icon: Clock, label: 'Time and length', value: `${formatTime(session.scheduledAt)} · ${formatDuration(session.durationMinutes)}` },
            { icon: Wallet, label: 'Session fee', value: formatUGX(session.fee) },
            { icon: MapPin, label: 'Meeting place', value: meetingPlace },
          ].map((item) => (
            <div key={item.label} className="min-w-0 rounded-2xl border border-white/15 bg-night-950/35 p-3.5 backdrop-blur">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-white/65">
                <item.icon className="h-3.5 w-3.5 text-volt-400" aria-hidden="true" />
                {item.label}
              </dt>
              <dd className="num mt-1 break-words text-sm font-semibold text-white">{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ── Status stepper ──────────────────────────────────────── */}
      <section className="glass mt-6 p-5 sm:p-6" aria-labelledby="progress-heading">
        <h2 id="progress-heading" className="text-xs font-semibold uppercase tracking-wider text-white/55">
          Session status
        </h2>
        <ol className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-0">
          {steps.map((step, index) => {
            const look = STEP_LOOK[step.state];
            const Icon = step.icon;
            const last = index === steps.length - 1;
            return (
              <li key={step.label} className="relative flex min-w-0 flex-1 items-center gap-3 sm:flex-col sm:items-center sm:text-center">
                {!last ? (
                  <span
                    className={`absolute hidden h-0.5 sm:left-[calc(50%+1.5rem)] sm:right-[calc(-50%+1.5rem)] sm:top-5 sm:block ${
                      steps[index + 1].state === 'upcoming' ? 'bg-white/10' : 'bg-gradient-to-r from-cobalt-400 to-volt-400/70'
                    }`}
                    aria-hidden="true"
                  />
                ) : null}
                <span className={`icon-tile h-10 w-10 rounded-full ${look.tile}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 sm:mt-2">
                  <span className={`block text-sm font-semibold ${step.state === 'upcoming' ? 'text-white/55' : 'text-white'}`}>
                    {step.label}
                  </span>
                  <span className="block text-xs text-white/50">{look.caption}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {session.message || session.notes ? (
            <div className="grid gap-4 md:grid-cols-2">
              {session.message ? (
                <div className={`glass p-5 ${session.notes ? '' : 'md:col-span-2'}`}>
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/55">
                    <span className="icon-tile icon-tile-cobalt h-7 w-7 rounded-lg">
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    {isTutor ? 'Message from the student' : 'Your message to the tutor'}
                  </p>
                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-white/75">
                    {session.message}
                  </p>
                </div>
              ) : null}
              {session.notes ? (
                <div className={`glass-strong p-5 ${session.message ? '' : 'md:col-span-2'}`}>
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cobalt-200">
                    <span className="icon-tile icon-tile-violet h-7 w-7 rounded-lg">
                      <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    Tutor notes
                  </p>
                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-white/80">
                    {session.notes}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <section aria-labelledby="actions-heading">
            <Card className="p-6 sm:p-7">
              <div className="flex items-center gap-3">
                <span className="icon-tile icon-tile-volt h-10 w-10 rounded-xl">
                  <ListChecks className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 id="actions-heading" className="font-display text-xl font-bold text-white">
                  What you can do
                </h2>
              </div>
              {session.status === 'REQUESTED' ? (
                <Alert tone="info" className="mt-4">
                  {isTutor
                    ? 'This request is waiting for your decision. Accept it to confirm the lesson, or decline it if you are not available. The student has already paid into escrow.'
                    : 'Your tutor has not confirmed this request yet. Your fee is held safely in escrow until the session is completed.'}
                </Alert>
              ) : null}

              {session.status === 'ACCEPTED' ? (
                myConfirmed ? (
                  <Alert tone="success" className="mt-4" title="Your confirmation is in">
                    Waiting for {counterpart.fullName} to confirm the session took place. The fee
                    stays in escrow until both of you confirm.
                  </Alert>
                ) : otherConfirmed ? (
                  <Alert tone="info" className="mt-4" title={`${counterpart.fullName} confirmed`}>
                    If the session took place, confirm it too. Payment is released to the tutor as
                    soon as both of you approve.
                  </Alert>
                ) : (
                  <Alert tone="info" className="mt-4">
                    This session is confirmed and the fee is held securely in escrow. After it takes
                    place, both you and {isTutor ? 'the student' : 'the tutor'} must confirm before
                    TutorUG releases payment.
                  </Alert>
                )
              ) : null}

              {session.status === 'COMPLETED' ? (
                <Alert tone="success" className="mt-4">
                  Both parties confirmed this session.
                  {isTutor
                    ? ' Your earnings have been released to your wallet, minus the TutorUG fee.'
                    : ' The tutor has been paid. Your fee is no longer held in escrow.'}
                  {actions.canReview
                    ? ' Share how it went to help other learners.'
                    : ' Thanks for taking part.'}
                </Alert>
              ) : null}

              {session.status === 'CANCELLED' || session.status === 'REJECTED' ? (
                <Alert tone="warning" className="mt-4">
                  {session.status === 'REJECTED'
                    ? 'The tutor could not take this session. Your fee has been refunded to your wallet — you can send a new request with a different time.'
                    : session.cancelledBy === session.student?.id
                      ? 'You cancelled this session. A cancellation penalty may have been applied — check your wallet for the exact refund amount.'
                      : session.cancelledBy === session.tutor?.id
                        ? 'The tutor cancelled this session. Your full fee has been refunded to your wallet, plus any applicable compensation.'
                        : 'This session was cancelled. Any applicable refund has been returned to your wallet.'}
                </Alert>
              ) : null}

              {session.status === 'DISPUTED' ? (
                <Alert tone="warning" className="mt-4" title="Under review">
                  {session.disputedBy === user?.id
                    ? 'You reported a problem with this session. '
                    : `${counterpart.fullName} reported a problem with this session. `}
                  The fee stays in escrow while the Tutor UG team reviews what happened, and both of
                  you will be told the outcome.
                  {session.disputeReason ? (
                    <span className="mt-2 block text-white/60">“{session.disputeReason}”</span>
                  ) : null}
                </Alert>
              ) : null}

              {session.disputeResolution ? (
                <p className="mt-4 text-sm text-white/60">{session.disputeResolution}</p>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <SessionActions
                  session={session}
                  onUpdated={(updated) => setData(updated)}
                />
                <DisputeButton session={session} onUpdated={(updated) => setData(updated)} />
              </div>

              {actions.canReview ? (
                <div className="ring-gradient mt-6 flex flex-col gap-4 rounded-2xl bg-volt-400/[0.05] p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <span className="icon-tile icon-tile-amber">
                      <Star className="h-5 w-5 fill-current" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">How was it?</p>
                      <p className="text-xs text-white/60">Your review helps other learners choose.</p>
                    </div>
                  </div>
                  <ButtonLink to={`/sessions/${session.id}/feedback`} leftIcon={Star}>
                    Write a review for {session.tutor.fullName}
                  </ButtonLink>
                </div>
              ) : null}

              {session.hasReview ? (
                <p className="mt-5 flex items-center gap-2 border-t border-white/[0.07] pt-5 text-sm text-white/60">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                  You have already reviewed this session.
                </p>
              ) : null}
            </Card>
          </section>

          <SessionChat session={session} />
        </div>

        {/* ---------------------------------------------------- Sidebar */}
        <aside className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:self-start">
          {/* Money / escrow */}
          <section className="glass-strong overflow-hidden p-6" aria-labelledby="money-heading">
            <div className="flex items-center justify-between gap-3">
              <h2 id="money-heading" className="text-xs font-semibold uppercase tracking-wider text-white/60">
                Session fee
              </h2>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${escrow.className}`}>
                <escrow.icon className="h-3.5 w-3.5" aria-hidden="true" />
                {escrow.label}
              </span>
            </div>
            <p className="num mt-2 font-display text-4xl font-extrabold tracking-tight text-white">{formatUGX(session.fee)}</p>
            <p className="mt-1 text-xs text-white/60">{escrow.hint}</p>

            {session.status === 'ACCEPTED' || session.status === 'COMPLETED' ? (
              <ul className="mt-5 space-y-2">
                {[
                  { label: 'Your confirmation', done: myConfirmed },
                  { label: `${isTutor ? 'Student' : 'Tutor'} confirmation`, done: otherConfirmed },
                ].map((item) => (
                  <li key={item.label} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-night-950/30 px-3 py-2.5">
                    <span className="text-sm text-white/70">{item.label}</span>
                    <span className={`inline-flex items-center gap-1 text-xs font-bold ${item.done ? 'text-emerald-300' : 'text-amber-200'}`}>
                      {item.done ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Hourglass className="h-3.5 w-3.5" aria-hidden="true" />}
                      {item.done ? 'Confirmed' : 'Pending'}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="divider-glow my-5" />
            <h2 className="text-sm font-bold text-white">Session summary</h2>
            <dl className="mt-3 space-y-2.5">
              {[
                { label: 'Subject', value: session.subject },
                {
                  label: 'Status',
                  value:
                    session.status === 'ACCEPTED' &&
                    (session.studentConfirmedAt || session.tutorConfirmedAt)
                      ? 'awaiting both confirmations'
                      : session.status.toLowerCase(),
                },
                { label: 'Duration', value: formatDuration(session.durationMinutes) },
                { label: 'Fee', value: formatUGX(session.fee) },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-3">
                  <dt className="text-sm text-white/55">{item.label}</dt>
                  <dd className="num text-right text-sm font-semibold capitalize text-white">{item.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {!isTutor ? (
            <Card className="p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/55">Your tutor</h2>
              <div className="mt-4 flex items-center gap-3">
                <Avatar name={session.tutor.fullName} src={session.tutor.avatarUrl} size="lg" />
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold text-white">
                    {session.tutor.fullName}
                  </p>
                  <StarRating value={session.tutor.rating} size="xs" />
                </div>
              </div>
              <ButtonLink
                to={`/tutors/${session.tutor.id}`}
                variant="outline"
                size="sm"
                className="mt-4"
                fullWidth
              >
                View tutor profile
              </ButtonLink>
            </Card>
          ) : (
            <Card className="p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/55">Your student</h2>
              <div className="mt-4 flex items-center gap-3">
                <Avatar name={session.student.fullName} src={session.student.avatarUrl} size="lg" />
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold text-white">
                    {session.student.fullName}
                  </p>
                  <p className="truncate text-xs text-white/55">{session.student.email}</p>
                </div>
              </div>
              {session.student.phone ? (
                <p className="mt-3 flex items-center gap-2 text-sm text-white/65">
                  <Phone className="h-4 w-4 text-cobalt-300" aria-hidden="true" />
                  {session.student.phone}
                </p>
              ) : null}
            </Card>
          )}

          <Card className="p-6">
            <div className="flex items-start gap-3">
              <span className="icon-tile icon-tile-emerald h-10 w-10 rounded-xl">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-white">Payment protection</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-white/60">
                  Your fee stays in escrow until both you and {isTutor ? 'the student' : 'the tutor'}{' '}
                  confirm the session took place. If a request is declined or cancelled, the fee is
                  refunded.
                </p>
                <Badge tone="accepted" className="mt-3" icon={<MessageSquare className="h-3 w-3" aria-hidden="true" />}>
                  In-app chat enabled
                </Badge>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}
