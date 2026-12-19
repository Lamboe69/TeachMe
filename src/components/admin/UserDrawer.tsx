import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  Ban,
  BookOpen,
  CalendarDays,
  Coins,
  ExternalLink,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  MessageSquareWarning,
  Phone,
  PlayCircle,
  Receipt,
  ShieldAlert,
  Sparkles,
  Star,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { services } from '@/services';
import { useAsyncData } from '@/hooks/useAsyncData';
import { cn } from '@/utils/cn';
import { toAppError } from '@/utils/apiError';
import { formatDate, formatDateTime, formatRate, formatRating, formatRelative, formatUGX, humanize } from '@/utils/format';
import type { AdminUser, AdminUserDetail } from '@/services/admin.types';
import { AdminButton, AdminError, AdminModal, AdminSkeleton, RolePill, StatusPill, useAdminToast } from './ui';
import { AdminDrawer, DrawerTabs } from './drawer';
import { EmptyState, ReasonModal, Stars, UserBadges } from './OpsKit';
import { reasonError, useCrossLink, useStableClose } from './OpsLib';
import { IncompleteWarning, RequestChangesModal, VettingChecklist, VettingNoteCallout, VettingStatus } from './TutorVetting';
import { tutorVetting } from './vetting';
import { AssessmentPanel } from './AssessmentPanel';

type Tab = 'overview' | 'sessions' | 'transactions' | 'reviews';

/** Full profile of one user with every admin operation on them. */
export function UserDrawer({
  userId,
  onClose,
  onChanged,
}: {
  userId: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { toast } = useAdminToast();
  const [tab, setTab] = useState<Tab>('overview');
  const [shownFor, setShownFor] = useState(userId);
  const [modal, setModal] = useState<'suspend' | 'wallet' | 'changes' | null>(null);
  const [busy, setBusy] = useState<'reactivate' | 'verify' | 'feature' | null>(null);
  if (shownFor !== userId) {
    setShownFor(userId);
    setTab('overview');
  }

  const detail = useAsyncData<AdminUserDetail | null>(
    () => (userId ? services.admin.getUser(userId) : Promise.resolve(null)),
    [userId],
  );
  const data = detail.data && detail.data.user.id === userId ? detail.data : null;
  const user = data?.user ?? null;

  const afterChange = (message: string) => {
    toast(message, 'success');
    detail.reload();
    onChanged();
  };

  const quick = async (kind: 'reactivate' | 'verify' | 'feature', run: () => Promise<unknown>, message: string) => {
    setBusy(kind);
    try {
      await run();
      afterChange(message);
    } catch (err) {
      toast(toAppError(err).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const isAdmin = user?.role === 'ADMIN';
  const tutor = user?.role === 'TUTOR';
  const vetting = user && tutor ? tutorVetting(user) : null;

  const footer = user ? (
    isAdmin ? (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Lock className="h-4 w-4" aria-hidden="true" />Admin accounts can't be suspended or adjusted here.
      </p>
    ) : (
      <>
        {tutor && vetting ? (
          <>
            {user.verified ? (
              <AdminButton
                icon={BadgeCheck}
                loading={busy === 'verify'}
                onClick={() => quick('verify', () => services.admin.setTutorVerified(user.id, false), `${user.fullName} is no longer verified.`)}
              >
                Unverify
              </AdminButton>
            ) : (
              <span title={vetting.blockedReason ?? undefined} className="inline-flex">
                <AdminButton
                  variant="primary"
                  icon={BadgeCheck}
                  loading={busy === 'verify'}
                  disabled={!vetting.complete || user.suspended}
                  onClick={() => quick('verify', () => services.admin.setTutorVerified(user.id, true), `${user.fullName} is now verified.`)}
                >
                  Verify
                </AdminButton>
              </span>
            )}
            <AdminButton icon={MessageSquareWarning} onClick={() => setModal('changes')}>Request changes</AdminButton>
            {user.verified ? (
              <AdminButton
                icon={Sparkles}
                loading={busy === 'feature'}
                disabled={user.suspended}
                onClick={() =>
                  quick('feature', () => services.admin.setTutorFeatured(user.id, !user.featured),
                    user.featured ? `${user.fullName} is no longer featured.` : `${user.fullName} is now featured in search.`)
                }
              >
                {user.featured ? 'Unfeature' : 'Feature'}
              </AdminButton>
            ) : null}
          </>
        ) : null}
        <AdminButton icon={Coins} onClick={() => setModal('wallet')}>Adjust wallet</AdminButton>
        {user.suspended ? (
          <AdminButton
            variant="primary"
            icon={PlayCircle}
            loading={busy === 'reactivate'}
            onClick={() => quick('reactivate', () => services.admin.reactivateUser(user.id), `${user.fullName} can sign in again.`)}
          >
            Reactivate
          </AdminButton>
        ) : (
          <AdminButton variant="ghost" icon={Ban} className="text-rose-600 hover:bg-rose-50 sm:ml-auto" onClick={() => setModal('suspend')}>Suspend</AdminButton>
        )}
      </>
    )
  ) : undefined;

  return (
    <>
      <AdminDrawer
        open={!!userId}
        onClose={onClose}
        title={user ? `${user.role === 'TUTOR' ? 'Tutor' : user.role === 'ADMIN' ? 'Admin' : 'Student'} profile` : 'User'}
        subtitle={user ? <span className="font-mono text-xs">ID {user.id}</span> : undefined}
        footer={footer}
      >
        {detail.error && !data ? (
          <div className="p-6"><AdminError error={detail.error} onRetry={detail.reload} title="Could not load this user" /></div>
        ) : !data || !user ? (
          <div className="space-y-4 p-6">
            <AdminSkeleton className="h-36 rounded-2xl" />
            <div className="grid grid-cols-3 gap-3">{[0, 1, 2].map((i) => <AdminSkeleton key={i} className="h-20" />)}</div>
            <AdminSkeleton className="h-48" />
          </div>
        ) : (
          <>
            <UserHero user={user} />
            <DrawerTabs
              tabs={[
                { id: 'overview', label: 'Overview' },
                { id: 'sessions', label: 'Sessions', count: data.sessions.length },
                { id: 'transactions', label: 'Transactions', count: data.transactions.length },
                { id: 'reviews', label: 'Reviews', count: data.reviews.length },
              ]}
              value={tab}
              onChange={setTab}
            />
            <div className="p-4 sm:p-6">
              {tab === 'overview' ? <OverviewTab user={user} onApproveUnit={vetting?.hasUnitToApprove && user ? () => void quick('verify', () => services.admin.setTutorVerified(user.id, true), `New unit approved for ${user.fullName}.`) : undefined} /> : null}
              {tab === 'sessions' ? <SessionsTab detail={data} /> : null}
              {tab === 'transactions' ? <TransactionsTab detail={data} /> : null}
              {tab === 'reviews' ? <ReviewsTab detail={data} /> : null}
            </div>
          </>
        )}
      </AdminDrawer>

      {user ? (
        <>
          <ReasonModal
            open={modal === 'suspend'}
            title={`Suspend ${user.fullName}?`}
            description={
              tutor
                ? 'They are signed out, cannot sign in, and their profile is hidden from search and booking. You can reactivate them at any time.'
                : 'They are signed out and cannot sign in until you reactivate them.'
            }
            confirmLabel="Suspend account"
            placeholder="e.g. Repeated no-shows reported by students"
            onClose={() => setModal(null)}
            onConfirm={async (reason) => {
              await services.admin.suspendUser(user.id, reason);
              setModal(null);
              afterChange(`${user.fullName} has been suspended.`);
            }}
          />
          {modal === 'changes' && tutor ? (
            <RequestChangesModal
              user={user}
              onClose={() => setModal(null)}
              onDone={() => {
                setModal(null);
                afterChange(`Change request sent to ${user.fullName}.`);
              }}
            />
          ) : null}
          {modal === 'wallet' ? (
            <WalletAdjustModal
              user={user}
              onClose={() => setModal(null)}
              onDone={(msg) => {
                setModal(null);
                afterChange(msg);
              }}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}

// ── hero ──────────────────────────────────────────────────────────────────────

function UserHero({ user }: { user: AdminUser }) {
  return (
    <div className="relative overflow-hidden bg-gradient-to-br from-[#1e3a8a] via-[#2563eb] to-[#7c3aed] px-5 py-6 text-white sm:px-6">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.12]"
        style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.6) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.6) 1px,transparent 1px)', backgroundSize: '22px 22px', maskImage: 'linear-gradient(to bottom left, black, transparent 70%)' }}
        aria-hidden="true"
      />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar name={user.fullName} src={user.avatarUrl} size="xl" className="ring-4 ring-white/25" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-xl font-semibold tracking-tight text-white">{user.fullName}</h3>
            <RolePill role={user.role} />
          </div>
          <div className="mt-2"><UserBadges user={user} /></div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-blue-50">
            <a href={`mailto:${user.email}`} className="inline-flex min-w-0 items-center gap-1.5 hover:text-white hover:underline">
              <Mail className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{user.email}</span>
            </a>
            {user.phone ? (
              <a href={`tel:${user.phone}`} className="inline-flex items-center gap-1.5 hover:text-white hover:underline">
                <Phone className="h-4 w-4" aria-hidden="true" />{user.phone}
              </a>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />Joined {formatDate(user.createdAt)}
            </span>
          </div>
        </div>
        {user.role === 'TUTOR' ? (
          <a
            href={`/tutors/${user.id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 self-start rounded-lg bg-white/15 px-3 py-1.5 text-sm font-medium text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/25"
          >
            Public profile <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        ) : null}
      </div>
    </div>
  );
}

// ── overview ──────────────────────────────────────────────────────────────────

function MoneyCard({ label, value, icon: Icon, tone }: { label: string; value: number; icon: LucideIcon; tone: 'blue' | 'violet' | 'red' }) {
  const tones = { blue: 'bg-blue-50 text-[#2563eb]', violet: 'bg-violet-50 text-[#7c3aed]', red: 'bg-rose-50 text-rose-600' };
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <span className={cn('grid h-7 w-7 place-items-center rounded-lg', tones[tone])}><Icon className="h-4 w-4" aria-hidden="true" /></span>
        {label}
      </div>
      <p className={cn('mt-2 text-lg tracking-tight tabular-nums', value === 0 ? 'font-medium text-slate-400' : tone === 'red' ? 'font-semibold text-rose-600' : 'font-semibold text-slate-900')}>
        {formatUGX(value)}
      </p>
    </div>
  );
}

function Fact({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <div className="text-sm font-medium text-slate-900">{children}</div>
      </div>
    </div>
  );
}

function OverviewTab({ user, onApproveUnit }: { user: AdminUser; onApproveUnit?: () => void }) {
  const w = user.wallet;
  return (
    <div className="space-y-4">
      {user.suspended ? (
        <div role="status" className="flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Suspended{user.suspendedAt ? ` ${formatRelative(user.suspendedAt)}` : ''}</p>
            <p className="mt-0.5">{user.suspendedReason ?? 'No reason recorded.'}</p>
            {user.suspendedAt ? <p className="mt-1 text-xs text-rose-700">{formatDateTime(user.suspendedAt)}</p> : null}
          </div>
        </div>
      ) : null}

      {user.tutor ? <VettingPanel user={user} /> : null}
      {user.tutor ? <AssessmentPanel userId={user.id} onApprove={onApproveUnit} /> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <MoneyCard label="Available" value={w?.availableBalance ?? 0} icon={Wallet} tone="blue" />
        <MoneyCard label="In escrow" value={w?.escrowBalance ?? 0} icon={Lock} tone="violet" />
        <MoneyCard label="Penalty debt" value={w?.debtBalance ?? 0} icon={AlertTriangle} tone="red" />
      </div>

      {user.tutor ? (
        <section className="rounded-2xl border border-slate-200/70 bg-white p-5">
          <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Tutor profile</h4>
          <div className="grid gap-4 sm:grid-cols-2">
            <Fact icon={BookOpen} label="Subjects">
              {user.tutor.subjects.length ? (
                <span className="mt-1 flex flex-wrap gap-1">
                  {user.tutor.subjects.map((s) => (
                    <span key={s} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{s}</span>
                  ))}
                </span>
              ) : '—'}
            </Fact>
            <Fact icon={Coins} label="Hourly rate"><span className="tabular-nums">{formatRate(user.tutor.hourlyRate)}</span></Fact>
            <Fact icon={Star} label="Rating">
              <span className="inline-flex items-center gap-2">
                {user.tutor.rating !== null ? <Stars rating={user.tutor.rating} /> : null}
                <span className="tabular-nums">{formatRating(user.tutor.rating)}</span>
                <span className="font-normal text-slate-500">({user.tutor.reviewCount} reviews)</span>
              </span>
            </Fact>
            <Fact icon={MapPin} label="Location">
              {user.tutor.location ?? '—'}
              {user.tutor.yearsExperience !== null ? <span className="font-normal text-slate-500"> · {user.tutor.yearsExperience} yrs experience</span> : null}
            </Fact>
            <Fact icon={CalendarDays} label="Weekly availability">
              {user.tutor.availableDays ? `${user.tutor.availableDays} day${user.tutor.availableDays === 1 ? '' : 's'} a week` : <span className="font-normal text-slate-500">No days open</span>}
            </Fact>
          </div>
        </section>
      ) : null}

      {user.bio ? (
        <section className="rounded-2xl border border-slate-200/70 bg-white p-5">
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Bio</h4>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{user.bio}</p>
        </section>
      ) : null}

      <section className="grid gap-3 rounded-2xl border border-slate-200/70 bg-white p-5 text-sm sm:grid-cols-2">
        <Fact icon={CalendarDays} label="Sessions"><span className="tabular-nums">{user.sessionCount}</span></Fact>
        <Fact icon={AlertTriangle} label="Accepted sessions cancelled">
          <span className="tabular-nums">{w?.acceptedCancellationCount ?? 0}</span>
        </Fact>
      </section>
    </div>
  );
}

function VettingPanel({ user }: { user: AdminUser }) {
  const vetting = tutorVetting(user);
  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Verification</h4>
        {user.verified ? (
          vetting.complete ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2563eb]"><BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />Verified</span>
          ) : (
            <IncompleteWarning vetting={vetting} />
          )
        ) : (
          <VettingStatus user={user} vetting={vetting} />
        )}
      </div>
      <VettingChecklist vetting={vetting} />
      <VettingNoteCallout user={user} className="mt-3" />
      {user.verified && !vetting.complete ? (
        <p className="mt-3 text-xs text-slate-500">
          This tutor was verified but their profile is now missing something. Request changes to notify them, or unverify.
        </p>
      ) : null}
    </section>
  );
}

// ── lists ─────────────────────────────────────────────────────────────────────

function SessionsTab({ detail }: { detail: AdminUserDetail }) {
  const link = useCrossLink();
  if (detail.sessions.length === 0) return <EmptyState icon={CalendarDays} title="No sessions yet" />;
  const me = detail.user.id;
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/70 bg-white">
      {detail.sessions.map((s) => {
        const other = s.student.id === me ? { role: 'with tutor', p: s.tutor } : { role: 'with student', p: s.student };
        return (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => link('sessions', 'session', s.id)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-blue-50/40"
            >
              <Avatar name={other.p.fullName} src={other.p.avatarUrl} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-900">{s.subject}</span>
                <span className="block truncate text-xs text-slate-500">{other.role} {other.p.fullName} · {formatDateTime(s.scheduledAt)}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <StatusPill status={s.status} />
                <span className="text-xs tabular-nums text-slate-600">{formatUGX(s.fee)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function TransactionsTab({ detail }: { detail: AdminUserDetail }) {
  if (detail.transactions.length === 0) return <EmptyState icon={Receipt} title="No transactions yet" />;
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/70 bg-white">
      {detail.transactions.map((t) => {
        const credit = t.amount > 0;
        return (
          <li key={t.id} className="flex items-center gap-3 px-4 py-3">
            <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg', credit ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500')}>
              {credit ? <ArrowDownLeft className="h-4 w-4" aria-hidden="true" /> : <ArrowUpRight className="h-4 w-4" aria-hidden="true" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-medium text-slate-900">{t.description || humanize(t.type)}</span>
                {t.type === 'ADJUSTMENT' ? <span className="rounded bg-violet-50 px-1.5 text-[10px] font-semibold uppercase text-[#7c3aed]">Admin</span> : null}
              </span>
              <span className="block text-xs text-slate-500">{humanize(t.type)} · {formatDateTime(t.createdAt)}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className={cn('block text-sm font-semibold tabular-nums', credit ? 'text-emerald-600' : 'text-slate-900')}>
                {credit ? '+' : '−'}{formatUGX(Math.abs(t.amount)).replace('UGX ', '')}
              </span>
              <span className="block text-[11px] tabular-nums text-slate-400">bal {formatUGX(t.balanceAfter)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function ReviewsTab({ detail }: { detail: AdminUserDetail }) {
  if (detail.reviews.length === 0) return <EmptyState icon={Star} title="No reviews" />;
  const isTutor = detail.user.role === 'TUTOR';
  return (
    <ul className="space-y-3">
      {detail.reviews.map((r) => {
        const other = isTutor ? r.student : r.tutor;
        return (
          <li key={r.id} className={cn('rounded-2xl border bg-white p-4', r.hidden ? 'border-dashed border-slate-300 opacity-80' : 'border-slate-200/70')}>
            <div className="flex items-center gap-3">
              <Avatar name={other.fullName} src={other.avatarUrl} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{isTutor ? `From ${other.fullName}` : `For ${other.fullName}`}</p>
                <p className="text-xs text-slate-500">{r.subject ?? 'Session'} · {formatDate(r.createdAt)}</p>
              </div>
              <Stars rating={r.rating} />
            </div>
            {r.comment ? <p className="mt-3 text-sm leading-relaxed text-slate-700">{r.comment}</p> : null}
            {r.hidden ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />Hidden{r.hiddenReason ? `: ${r.hiddenReason}` : ''}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

// ── wallet adjustment ─────────────────────────────────────────────────────────

function WalletAdjustModal({ user, onClose, onDone }: { user: AdminUser; onClose: () => void; onDone: (message: string) => void }) {
  const [direction, setDirection] = useState<'credit' | 'debit'>('credit');
  const [amountText, setAmountText] = useState('');
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const safeClose = useStableClose(onClose, submitting);

  const available = user.wallet?.availableBalance ?? 0;
  const digits = amountText.replace(/[^\d]/g, '');
  const amount = digits ? Number(digits) : 0;
  const signed = direction === 'credit' ? amount : -amount;
  const after = available + signed;
  const amountErr = amount <= 0 ? 'Enter an amount in UGX.' : direction === 'debit' && amount > available ? `They only have ${formatUGX(available)} available.` : null;
  const reasonErr = reasonError(reason);

  const submit = async () => {
    setTouched(true);
    if (amountErr || reasonErr) return;
    setSubmitting(true);
    setError(null);
    try {
      await services.admin.adjustWallet(user.id, signed, reason.trim());
      onDone(direction === 'credit' ? `Credited ${formatUGX(amount)} to ${user.fullName}.` : `Debited ${formatUGX(amount)} from ${user.fullName}.`);
    } catch (err) {
      setError(toAppError(err).message);
      setSubmitting(false);
    }
  };

  return (
    <AdminModal
      open
      onClose={safeClose}
      title={`Adjust ${user.fullName}'s wallet`}
      description="A manual, audited correction to their available balance. Both sides are recorded in the ledger."
      footer={
        <>
          <AdminButton onClick={onClose} disabled={submitting}>Go back</AdminButton>
          <AdminButton variant={direction === 'debit' ? 'danger' : 'primary'} loading={submitting} onClick={submit}>
            {direction === 'credit' ? 'Credit wallet' : 'Debit wallet'}
          </AdminButton>
        </>
      }
    >
      <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="Direction">
        {(['credit', 'debit'] as const).map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={direction === d}
            onClick={() => setDirection(d)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition',
              direction === d ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900',
            )}
          >
            {d === 'credit' ? <ArrowDownLeft className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <ArrowUpRight className="h-4 w-4 text-rose-600" aria-hidden="true" />}
            {d === 'credit' ? 'Credit (add)' : 'Debit (remove)'}
          </button>
        ))}
      </div>

      <label className="mt-4 block text-sm font-medium text-slate-900">
        Amount
        <span className="relative mt-1.5 block">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">UGX</span>
          <input
            inputMode="numeric"
            className="admin-input pl-12 tabular-nums"
            placeholder="50,000"
            value={digits ? Number(digits).toLocaleString('en-US') : ''}
            aria-invalid={touched && !!amountErr}
            onChange={(e) => setAmountText(e.target.value.slice(0, 14))}
          />
        </span>
      </label>
      {touched && amountErr ? <p className="mt-1 text-xs text-rose-600">{amountErr}</p> : null}

      <div className="mt-4 grid grid-cols-3 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center text-xs text-slate-500">
        <div>
          <p>Now</p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{formatUGX(available)}</p>
        </div>
        <div>
          <p>{direction === 'credit' ? 'Add' : 'Remove'}</p>
          <p className={cn('mt-0.5 text-sm font-semibold tabular-nums', direction === 'credit' ? 'text-emerald-600' : 'text-rose-600')}>
            {direction === 'credit' ? '+' : '−'}{formatUGX(amount)}
          </p>
        </div>
        <div>
          <p>After</p>
          <p className={cn('mt-0.5 text-sm font-semibold tabular-nums', after < 0 ? 'text-rose-600' : 'text-slate-900')}>{formatUGX(after)}</p>
        </div>
      </div>

      {direction === 'credit' ? (
        <p className="mt-3 flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          Credits are paid out of platform revenue. The platform balance must cover the amount.
        </p>
      ) : (
        <p className="mt-3 flex gap-2 rounded-lg bg-slate-100 p-3 text-xs text-slate-700">
          <Coins className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          Debited funds move to the platform account.
        </p>
      )}

      <label className="mt-4 block text-sm font-medium text-slate-900">
        Reason <span className="text-rose-600" aria-hidden="true">*</span>
        <textarea
          className="admin-input mt-1.5 h-20 resize-y py-2"
          maxLength={500}
          placeholder="e.g. Goodwill credit for a failed payout"
          value={reason}
          aria-invalid={touched && !!reasonErr}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      {touched && reasonErr ? <p className="mt-1 text-xs text-rose-600">{reasonErr}</p> : null}
      {error ? <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
    </AdminModal>
  );
}
