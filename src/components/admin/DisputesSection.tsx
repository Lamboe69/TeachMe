import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Hourglass, Lock, MessageSquareText, Scale, ShieldCheck, Undo2 } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { cn } from '@/utils/cn';
import { formatDateTime, formatRelative, formatUGX } from '@/utils/format';
import type { AppError } from '@/utils/apiError';
import type { AdminSession } from '@/services/admin.types';
import type { DisputeOutcome } from '@/services/types';
import { AdminButton, AdminError, StatusPill } from './ui';
import { SessionDrawer } from './SessionDrawer';
import { ResolveDisputeModal } from './OpsSessionActions';
import { Kpi, KpiGrid, OpsPanel, OpsPanelHeader, OpsSkeleton } from './OpsKit';
import { daysSince, plural, useDrawerParam } from './OpsLib';

/** The dispute queue: oldest first, with the evidence and both resolutions one click away. */
export function DisputesSection({
  sessions,
  loading,
  error,
  onRetry,
  onChanged,
}: {
  sessions: AdminSession[] | null;
  loading: boolean;
  error: AppError | null;
  onRetry: () => void;
  onChanged: () => void;
}) {
  const [pending, setPending] = useState<{ session: AdminSession; outcome: DisputeOutcome } | null>(null);
  const [now] = useState(() => Date.now());
  const drawer = useDrawerParam('session');
  const [drawerTab, setDrawerTab] = useState<'details' | 'chat'>('details');
  const openDrawer = (id: string, tab: 'details' | 'chat') => {
    setDrawerTab(tab);
    drawer.open(id);
  };

  const all = useMemo(() => sessions ?? [], [sessions]);
  const open = useMemo(
    () =>
      all
        .filter((s) => s.status === 'DISPUTED')
        .sort((a, b) => (a.disputedAt ?? a.updatedAt ?? '').localeCompare(b.disputedAt ?? b.updatedAt ?? '')),
    [all],
  );
  const resolved = useMemo(
    () =>
      all
        .filter((s) => s.disputeResolution && s.status !== 'DISPUTED')
        .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
        .slice(0, 20),
    [all],
  );

  if (error && !sessions) return <AdminError error={error} onRetry={onRetry} title="Could not load disputes" />;
  if (loading && !sessions) return <OpsSkeleton kpis={4} />;

  const held = open.reduce((sum, s) => sum + (s.fee ?? 0), 0);
  const ages = open.map((s) => daysSince(s.disputedAt ?? s.updatedAt, now) ?? 0);
  const oldest = ages.length ? Math.max(...ages) : 0;
  const selected = drawer.id ? all.find((s) => s.id === drawer.id) : undefined;
  const everDisputed = all.filter((s) => s.status === 'DISPUTED' || s.disputeResolution || s.disputeReason).length;
  const finished = all.filter((s) => s.status === 'COMPLETED' || s.status === 'DISPUTED' || s.disputeResolution).length;
  const disputeRate = finished ? Math.round((everDisputed / finished) * 100) : null;

  return (
    <div className="space-y-5">
      {open.length > 0 ? (
      <KpiGrid cols={4}>
        <Kpi label="Open disputes" value={open.length.toLocaleString('en-US')} icon={Scale} tone={open.length ? 'amber' : 'green'} />
        <Kpi label="Held in escrow" value={formatUGX(held)} icon={Lock} tone="violet" hint="Payout paused until you decide" />
        <Kpi label="Oldest open" value={open.length ? plural(oldest, 'day') : '—'} icon={Hourglass} tone={oldest >= 3 ? 'red' : 'slate'} />
        <Kpi label="Dispute rate" value={disputeRate === null ? '—' : `${disputeRate}%`} hint={`of ${plural(finished, 'finished session')}`} icon={CheckCircle2} tone="green" />
      </KpiGrid>
      ) : null}

      {open.length === 0 ? (
        <OpsPanel className="flex flex-col items-center px-6 py-12 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-emerald-50 to-blue-50 text-emerald-600 ring-1 ring-emerald-100">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </span>
          <p className="mt-3 text-base font-semibold tracking-tight">No open disputes</p>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            When a student or tutor reports a problem, the fee is frozen and the case lands here with the chat history.
            {finished ? ` ${disputeRate}% of ${plural(finished, 'finished session')} have been disputed so far.` : ''}
          </p>
        </OpsPanel>
      ) : (
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Clock className="h-4 w-4" aria-hidden="true" />
            {plural(open.length, 'case')} waiting · oldest first. Read the chat before deciding.
          </p>
          {open.map((s, i) => (
            <CaseCard
              key={s.id}
              session={s}
              age={ages[i]}
              onView={() => openDrawer(s.id, 'chat')}
              onResolve={(outcome) => setPending({ session: s, outcome })}
            />
          ))}
        </div>
      )}

      {resolved.length > 0 ? (
        <OpsPanel>
          <OpsPanelHeader title="Recently resolved" hint="The last 20 decisions" />
          <ul className="divide-y divide-slate-100">
            {resolved.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => openDrawer(s.id, 'details')} className="flex w-full flex-wrap items-center gap-3 px-5 py-3 text-left text-sm transition hover:bg-blue-50/40">
                  <StatusPill status={s.status} />
                  <span className="font-medium text-slate-900">{s.subject}</span>
                  <span className="text-slate-500">{s.student.fullName} → {s.tutor.fullName}</span>
                  <span className="w-full text-xs text-slate-500 sm:w-auto sm:flex-1 sm:text-right">{s.disputeResolution}</span>
                </button>
              </li>
            ))}
          </ul>
        </OpsPanel>
      ) : null}

      <ResolveDisputeModal
        pending={pending}
        onClose={() => setPending(null)}
        onDone={() => {
          setPending(null);
          onChanged();
        }}
      />
      <SessionDrawer sessionId={drawer.id} session={selected} loading={loading} initialTab={drawerTab} onClose={drawer.close} onChanged={onChanged} />
    </div>
  );
}

function CaseCard({
  session: s,
  age,
  onView,
  onResolve,
}: {
  session: AdminSession;
  age: number;
  onView: () => void;
  onResolve: (outcome: DisputeOutcome) => void;
}) {
  const byTutor = s.disputedBy === s.tutor.id;
  const reporter = byTutor ? s.tutor : s.student;
  const urgent = age >= 3;
  return (
    <OpsPanel className={cn('relative', urgent && 'ring-1 ring-rose-200')}>
      <span className={cn('absolute inset-y-0 left-0 w-1', urgent ? 'bg-rose-500' : 'bg-amber-400')} aria-hidden="true" />
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <StatusPill status={s.status} />
            <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium', urgent ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600')}>
              <Hourglass className="h-3 w-3" aria-hidden="true" />
              {age === 0 ? 'Opened today' : `Open ${plural(age, 'day')}`}
            </span>
            <span className="text-slate-500">reported {formatRelative(s.disputedAt ?? s.updatedAt)}</span>
          </div>
          <h3 className="mt-2 text-base font-semibold tracking-tight text-slate-900">{s.subject}</h3>
          <p className="text-sm text-slate-500">{formatDateTime(s.scheduledAt)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 px-4 py-2 text-right ring-1 ring-slate-200/70">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">In escrow</p>
          <p className="text-xl font-semibold tabular-nums text-slate-900">{formatUGX(s.fee)}</p>
        </div>
      </div>

      <div className="grid gap-5 px-5 py-4 sm:px-6 lg:grid-cols-[1fr_15rem]">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap gap-3">
            {[
              { p: s.student, role: 'Student' },
              { p: s.tutor, role: 'Tutor' },
            ].map(({ p, role }) => (
              <span key={role} className="flex min-w-0 items-center gap-2 rounded-full bg-slate-50 py-1 pl-1 pr-3 ring-1 ring-slate-200/70">
                <Avatar name={p.fullName} src={p.avatarUrl} size="sm" />
                <span className="min-w-0 text-sm">
                  <span className="block truncate font-medium text-slate-900">{p.fullName}</span>
                  <span className="block text-[11px] text-slate-500">
                    {role}
                    {p.id === reporter.id ? ' · raised the dispute' : ''}
                  </span>
                </span>
              </span>
            ))}
          </div>
          <figure>
            <figcaption className="text-xs font-medium text-slate-500">{reporter.fullName} ({byTutor ? 'tutor' : 'student'}) says</figcaption>
            <blockquote className="mt-1.5 rounded-xl border-l-4 border-amber-400 bg-amber-50/50 p-3 text-sm leading-relaxed text-slate-800">
              {s.disputeReason ?? 'No reason given.'}
            </blockquote>
          </figure>
        </div>
        <div className="flex flex-col gap-2">
          <AdminButton variant="primary" icon={CheckCircle2} onClick={() => onResolve('PAY_TUTOR')}>Pay the tutor</AdminButton>
          <AdminButton icon={Undo2} onClick={() => onResolve('REFUND_STUDENT')}>Refund the student</AdminButton>
          <AdminButton variant="ghost" icon={MessageSquareText} onClick={onView}>View chat &amp; details</AdminButton>
        </div>
      </div>
    </OpsPanel>
  );
}
