import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Circle,
  ExternalLink,
  MessageSquare,
  Scale,
  Undo2,
  Wallet,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { services } from '@/services';
import { useAsyncData } from '@/hooks/useAsyncData';
import { cn } from '@/utils/cn';
import { formatDateTime, formatDuration, formatRelative, formatTime, formatUGX } from '@/utils/format';
import type { AdminSession } from '@/services/admin.types';
import type { SessionMessage } from '@/types';
import type { AppError } from '@/utils/apiError';
import type { DisputeOutcome } from '@/services/types';
import { AdminButton, AdminError, AdminSkeleton, StatusPill } from './ui';
import { AdminDrawer, DrawerTabs } from './drawer';
import { EmptyState } from './OpsKit';
import { useCrossLink } from './OpsLib';
import { CancelSessionModal, ResolveDisputeModal } from './OpsSessionActions';

type Tab = 'details' | 'chat';

/**
 * Everything about one session: timeline, people, money, dispute and the chat
 * transcript, with admin actions. `session` is looked up by the caller from
 * the list it already has; undefined while that list is loading.
 */
export function SessionDrawer({
  sessionId,
  session,
  loading,
  onClose,
  onChanged,
  initialTab = 'details',
}: {
  sessionId: string | null;
  session: AdminSession | null | undefined;
  loading?: boolean;
  onClose: () => void;
  onChanged: () => void;
  /** Tab shown when a session is opened (e.g. 'chat' from the dispute queue). */
  initialTab?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [shownFor, setShownFor] = useState(sessionId);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [resolve, setResolve] = useState<DisputeOutcome | null>(null);
  if (shownFor !== sessionId) {
    setShownFor(sessionId);
    setTab(initialTab);
  }

  const messages = useAsyncData(
    () => (sessionId ? services.admin.listSessionMessages(sessionId) : Promise.resolve([])),
    [sessionId],
  );

  const open = !!sessionId;
  const s = session ?? null;
  const canCancel = s && (s.status === 'REQUESTED' || s.status === 'ACCEPTED');
  const disputed = s?.status === 'DISPUTED';

  const done = () => {
    setCancelOpen(false);
    setResolve(null);
    onChanged();
  };

  const footer = s && (canCancel || disputed) ? (
    <>
      {disputed ? (
        <>
          <AdminButton variant="primary" icon={CheckCircle2} onClick={() => setResolve('PAY_TUTOR')}>Pay tutor</AdminButton>
          <AdminButton icon={Undo2} onClick={() => setResolve('REFUND_STUDENT')}>Refund student</AdminButton>
        </>
      ) : null}
      {canCancel ? (
        <AdminButton variant="danger" icon={XCircle} onClick={() => setCancelOpen(true)}>Cancel &amp; refund</AdminButton>
      ) : null}
      <span className="ml-auto hidden text-xs text-slate-500 sm:block">Both people are notified.</span>
    </>
  ) : undefined;

  return (
    <>
      <AdminDrawer
        open={open}
        onClose={onClose}
        title={s ? s.subject : 'Session'}
        subtitle={
          s ? (
            <span className="flex flex-wrap items-center gap-2">
              <StatusPill status={s.status} />
              <span>{formatDateTime(s.scheduledAt)} · {formatDuration(s.durationMinutes)}</span>
            </span>
          ) : undefined
        }
        footer={footer}
      >
        {!s ? (
          loading ? (
            <div className="space-y-4 p-6">
              <AdminSkeleton className="h-24" />
              <AdminSkeleton className="h-40" />
              <AdminSkeleton className="h-56" />
            </div>
          ) : (
            <EmptyState icon={AlertTriangle} title="Session not found">
              It may have been removed, or the link is out of date.
            </EmptyState>
          )
        ) : (
          <>
            <DrawerTabs
              tabs={[
                { id: 'details', label: 'Details' },
                { id: 'chat', label: 'Chat', count: messages.loading ? undefined : messages.data?.length },
              ]}
              value={tab}
              onChange={setTab}
            />
            {tab === 'details' ? <SessionDetails session={s} /> : (
              <ChatTranscript session={s} messages={messages} />
            )}
          </>
        )}
      </AdminDrawer>
      <CancelSessionModal session={cancelOpen ? s : null} onClose={() => setCancelOpen(false)} onDone={done} />
      <ResolveDisputeModal pending={s && resolve ? { session: s, outcome: resolve } : null} onClose={() => setResolve(null)} onDone={done} />
    </>
  );
}

// ── details ───────────────────────────────────────────────────────────────────

function Block({ title, icon: Icon, children, className }: { title: string; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-2xl border border-slate-200/70 bg-white p-4 sm:p-5', className)}>
      <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
        {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
        {title}
      </h3>
      {children}
    </section>
  );
}

function who(s: AdminSession, id: string | null): string {
  if (!id) return 'Unknown';
  if (id === s.student.id) return `${s.student.fullName} (student)`;
  if (id === s.tutor.id) return `${s.tutor.fullName} (tutor)`;
  if (id === 'ADMIN') return 'An admin';
  if (id === 'SYSTEM') return 'The system (automatic)';
  if (id === 'MUTUAL') return 'Both people (mutual)';
  return id;
}

function SessionDetails({ session: s }: { session: AdminSession }) {
  const link = useCrossLink();
  const fee = s.fee ?? 0;
  const net = fee - s.platformFee;
  const moneyState =
    s.status === 'COMPLETED' ? { label: 'Paid out to tutor', tone: 'text-emerald-700 bg-emerald-50' }
    : s.status === 'CANCELLED' || s.status === 'REJECTED' ? { label: 'Settled / refunded', tone: 'text-slate-700 bg-slate-100' }
    : s.status === 'DISPUTED' ? { label: 'Frozen in escrow', tone: 'text-amber-800 bg-amber-50' }
    : { label: 'Held in escrow', tone: 'text-blue-700 bg-blue-50' };

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <Block title="Participants">
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { role: 'Student', id: s.student.id, name: s.student.fullName, email: s.student.email, src: s.student.avatarUrl },
            { role: 'Tutor', id: s.tutor.id, name: s.tutor.fullName, email: s.tutor.email, src: s.tutor.avatarUrl },
          ].map((p) => (
            <button
              key={p.role}
              type="button"
              onClick={() => link('users', 'user', p.id)}
              className="group flex items-center gap-3 rounded-xl border border-slate-200/80 p-3 text-left transition hover:border-[#2563eb]/40 hover:bg-blue-50/40"
            >
              <Avatar name={p.name} src={p.src} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">{p.role}</span>
                <span className="block truncate font-medium text-slate-900">{p.name}</span>
                {p.email ? <span className="block truncate text-xs text-slate-500">{p.email}</span> : null}
              </span>
              <ExternalLink className="h-4 w-4 text-slate-300 group-hover:text-[#2563eb]" aria-label="Open user" />
            </button>
          ))}
        </div>
      </Block>

      <Block title="Timeline" icon={CalendarClock}>
        <Timeline session={s} />
      </Block>

      <Block title="Money" icon={Wallet}>
        <dl className="space-y-2 text-sm">
          <Row label="Session fee" value={formatUGX(fee)} />
          <Row label="Platform fee" value={`− ${formatUGX(s.platformFee)}`} muted />
          <div className="border-t border-dashed border-slate-200 pt-2">
            <Row label="Tutor receives" value={formatUGX(net)} strong />
          </div>
        </dl>
        <p className={cn('mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-medium', moneyState.tone)}>{moneyState.label}</p>
      </Block>

      {s.status === 'DISPUTED' || s.disputeReason ? (
        <Block title="Dispute" icon={Scale} className={s.status === 'DISPUTED' ? 'border-amber-200 bg-amber-50/40' : undefined}>
          <p className="text-sm text-slate-600">
            Raised by <span className="font-medium text-slate-900">{who(s, s.disputedBy)}</span>
            {s.disputedAt ? <> · {formatRelative(s.disputedAt)}</> : null}
          </p>
          <blockquote className="mt-2 rounded-lg border-l-4 border-amber-400 bg-white p-3 text-sm text-slate-800">
            {s.disputeReason ?? 'No reason given.'}
          </blockquote>
          {s.disputeResolution ? (
            <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
              <span className="font-medium">Resolution:</span> {s.disputeResolution}
            </p>
          ) : null}
        </Block>
      ) : null}

      {s.status === 'CANCELLED' || s.status === 'REJECTED' ? (
        <Block title={s.status === 'REJECTED' ? 'Declined' : 'Cancellation'} icon={XCircle}>
          <p className="text-sm text-slate-600">
            By <span className="font-medium text-slate-900">{who(s, s.cancelledBy ?? (s.status === 'REJECTED' ? s.tutor.id : null))}</span>
          </p>
          {s.cancellationReason ? <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-800">{s.cancellationReason}</p> : null}
        </Block>
      ) : null}

      {s.message || s.notes ? (
        <Block title="Notes">
          {s.message ? (
            <div>
              <p className="text-xs font-medium text-slate-500">Student's request</p>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-800">{s.message}</p>
            </div>
          ) : null}
          {s.notes ? (
            <div className={s.message ? 'mt-3' : undefined}>
              <p className="text-xs font-medium text-slate-500">Session notes</p>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-800">{s.notes}</p>
            </div>
          ) : null}
        </Block>
      ) : null}

      <p className="px-1 text-xs text-slate-400">Session ID <span className="font-mono">{s.id}</span></p>
    </div>
  );
}

function Row({ label, value, muted, strong }: { label: string; value: string; muted?: boolean; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className={muted ? 'text-slate-500' : 'text-slate-700'}>{label}</dt>
      <dd className={cn('tabular-nums', strong ? 'text-base font-semibold text-slate-900' : muted ? 'text-slate-500' : 'text-slate-900')}>{value}</dd>
    </div>
  );
}

type StepState = 'done' | 'current' | 'upcoming' | 'bad' | 'warn';
interface Step {
  label: string;
  at?: string | null;
  detail?: string;
  state: StepState;
}

function buildSteps(s: AdminSession, now: number): Step[] {
  const accepted = ['ACCEPTED', 'COMPLETED', 'DISPUTED'].includes(s.status);
  const happened = new Date(s.scheduledAt).getTime() <= now;
  const steps: Step[] = [{ label: 'Requested', at: s.createdAt, detail: `by ${s.student.fullName}`, state: 'done' }];

  if (s.status === 'REJECTED') {
    steps.push({ label: 'Declined by tutor', at: s.updatedAt, state: 'bad' });
    return steps;
  }
  if (s.status === 'CANCELLED' && !s.tutorConfirmedAt && !s.studentConfirmedAt) {
    steps.push({ label: 'Cancelled', at: s.updatedAt, detail: s.cancellationReason ?? undefined, state: 'bad' });
    return steps;
  }
  steps.push({ label: s.status === 'REQUESTED' ? 'Waiting for the tutor to accept' : 'Accepted by tutor', state: accepted ? 'done' : s.status === 'REQUESTED' ? 'current' : 'upcoming' });
  steps.push({
    label: happened ? 'Session time' : 'Scheduled',
    at: s.scheduledAt,
    state: accepted && happened ? 'done' : s.status === 'ACCEPTED' ? 'current' : 'upcoming',
  });
  if (s.tutorConfirmedAt) steps.push({ label: 'Tutor confirmed it happened', at: s.tutorConfirmedAt, state: 'done' });
  if (s.studentConfirmedAt) steps.push({ label: 'Student confirmed it happened', at: s.studentConfirmedAt, state: 'done' });

  if (s.status === 'DISPUTED') {
    steps.push({ label: 'Disputed — awaiting decision', at: s.disputedAt, detail: s.disputeReason ?? undefined, state: 'warn' });
  } else if (s.status === 'COMPLETED') {
    if (s.disputedAt) steps.push({ label: 'Disputed', at: s.disputedAt, state: 'warn' });
    steps.push({ label: s.disputeResolution ? 'Resolved — tutor paid' : 'Completed — tutor paid', at: s.updatedAt, state: 'done' });
  } else if (s.status === 'CANCELLED') {
    if (s.disputedAt) steps.push({ label: 'Disputed', at: s.disputedAt, state: 'warn' });
    steps.push({ label: s.disputeResolution ? 'Resolved — student refunded' : 'Cancelled', at: s.updatedAt, state: 'bad' });
  } else {
    steps.push({ label: 'Completed', state: 'upcoming' });
  }
  return steps;
}

const STEP_ICON: Record<StepState, { icon: LucideIcon; cls: string }> = {
  done: { icon: CheckCircle2, cls: 'text-emerald-600 bg-emerald-50' },
  current: { icon: Circle, cls: 'text-[#2563eb] bg-blue-50 ring-2 ring-blue-200' },
  upcoming: { icon: Circle, cls: 'text-slate-300 bg-slate-50' },
  bad: { icon: XCircle, cls: 'text-rose-600 bg-rose-50' },
  warn: { icon: AlertTriangle, cls: 'text-amber-600 bg-amber-50' },
};

function Timeline({ session }: { session: AdminSession }) {
  const [now] = useState(() => Date.now());
  const steps = buildSteps(session, now);
  return (
    <ol className="relative">
      {steps.map((step, i) => {
        const meta = STEP_ICON[step.state];
        const Icon = meta.icon;
        return (
          <li key={`${step.label}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 ? <span className="absolute left-[13px] top-7 h-[calc(100%-1.5rem)] w-px bg-slate-200" aria-hidden="true" /> : null}
            <span className={cn('relative z-[1] grid h-7 w-7 shrink-0 place-items-center rounded-full', meta.cls)}>
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn('text-sm font-medium', step.state === 'upcoming' ? 'text-slate-400' : 'text-slate-900')}>{step.label}</p>
              {step.at ? <p className="text-xs tabular-nums text-slate-500">{formatDateTime(step.at)}</p> : null}
              {step.detail ? <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{step.detail}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ── chat ──────────────────────────────────────────────────────────────────────

function ChatTranscript({
  session: s,
  messages,
}: {
  session: AdminSession;
  messages: { data: SessionMessage[] | null; error: AppError | null; loading: boolean; reload: () => void };
}) {
  if (messages.error) return <div className="p-6"><AdminError error={messages.error} onRetry={messages.reload} title="Could not load the chat" /></div>;
  if (!messages.data || messages.loading) {
    return (
      <div className="space-y-3 p-6">
        {[0, 1, 2].map((i) => <AdminSkeleton key={i} className={cn('h-12', i % 2 ? 'ml-auto w-2/3' : 'w-3/4')} />)}
      </div>
    );
  }
  if (messages.data.length === 0) {
    return (
      <EmptyState icon={MessageSquare} title="No messages">
        {s.student.fullName} and {s.tutor.fullName} haven't chatted in this session.
      </EmptyState>
    );
  }
  const days = messages.data.map((m) => (m.createdAt ? formatDateTime(m.createdAt).split(' at ')[0] : ''));
  return (
    <div className="space-y-2 p-4 sm:p-6">
      <p className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-center text-xs text-slate-500">
        Read-only transcript · student on the left, tutor on the right
      </p>
      {messages.data.map((m, i) => {
        const fromTutor = m.senderId === s.tutor.id;
        const fromStudent = m.senderId === s.student.id;
        const day = days[i];
        const showDay = day && (i === 0 || days[i - 1] !== day);
        return (
          <div key={m.id}>
            {showDay ? <p className="my-3 text-center text-[11px] font-medium uppercase tracking-wider text-slate-400">{day}</p> : null}
            {!fromTutor && !fromStudent ? (
              <p className="mx-auto max-w-[85%] rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-900">
                <span className="font-medium">{m.senderName}:</span> {m.body}
              </p>
            ) : (
              <div className={cn('flex items-end gap-2', fromTutor && 'flex-row-reverse')}>
                <Avatar name={m.senderName} src={fromTutor ? s.tutor.avatarUrl : s.student.avatarUrl} size="sm" />
                <div
                  className={cn(
                    'max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-sm',
                    fromTutor ? 'rounded-br-md bg-[#2563eb] text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800',
                  )}
                >
                  <p className={cn('text-[11px] font-semibold', fromTutor ? 'text-blue-100' : 'text-slate-500')}>{m.senderName}</p>
                  <p className="whitespace-pre-line break-words">{m.body}</p>
                  <p className={cn('mt-0.5 text-right text-[10px] tabular-nums', fromTutor ? 'text-blue-100' : 'text-slate-400')}>{formatTime(m.createdAt)}</p>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
