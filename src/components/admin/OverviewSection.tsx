import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Banknote,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Gauge,
  Hourglass,
  LineChart as LineChartIcon,
  ShieldCheck,
  Landmark,
  Megaphone,
  Sparkles,
  Star,
  Trophy,
  UserPlus,
  Users,
  Wallet as WalletIcon,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { useAuth } from '@/context/AuthContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { cn } from '@/utils/cn';
import { formatUGX } from '@/utils/format';
import type { AppError } from '@/utils/apiError';
import type { Wallet, WalletTransaction } from '@/types';
import type { AdminSession, AdminStats, AdminUser } from '@/services/admin.types';
import {
  absoluteTime,
  activityFeed,
  ADMIN_TIME_ZONE,
  bookingsPerDay,
  monthToDateChange,
  compactNumber,
  greeting,
  relativeTime,
  revenuePerDay,
  revenuePerMonth,
  signupsPerDay,
  signupsPerMonth,
  staleRequests,
  statusBreakdown,
  topSubjects,
  unverifiedTutors,
  windowTotals,
  type ActivityKind,
} from './analytics';
import { ChartCard, ColumnChart, GroupedColumnChart, LineChart, RankedBars, SegmentedBar, Sparkline } from './charts';
import { SERIES } from './palette';
import { AdminButton, AdminCard, AdminError, AdminSkeleton, StatTile } from './ui';
import type { AdminSection, AttentionItem } from './adminNav';
import { GettingStarted, type LaunchStep } from './GettingStarted';
import { tutorVetting } from './vetting';

export interface AdminData {
  stats: AdminStats | null;
  users: AdminUser[] | null;
  sessions: AdminSession[] | null;
  ledger: WalletTransaction[] | null;
  wallet?: Wallet | null;
}

const ugx = (v: number) => `UGX ${v.toLocaleString('en-US')}`;
const ugxShort = (v: number) => `UGX ${compactNumber(v)}`;

const ACTIVITY_META: Record<ActivityKind, { icon: LucideIcon; className: string }> = {
  signup: { icon: UserPlus, className: 'bg-violet-50 text-violet-600 ring-violet-100' },
  booking: { icon: CalendarPlus, className: 'bg-blue-50 text-blue-600 ring-blue-100' },
  completed: { icon: CheckCircle2, className: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
  cancelled: { icon: XCircle, className: 'bg-rose-50 text-rose-600 ring-rose-100' },
  disputed: { icon: AlertTriangle, className: 'bg-amber-50 text-amber-600 ring-amber-100' },
  'ledger-in': { icon: Banknote, className: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
  'ledger-out': { icon: WalletIcon, className: 'bg-slate-100 text-slate-600 ring-slate-200' },
};

export function OverviewSection({
  data,
  attention = [],
  loading,
  error,
  onRetry,
  onNavigate,
}: {
  data: AdminData;
  attention?: AttentionItem[];
  loading: boolean;
  error: AppError | null;
  onRetry: () => void;
  onNavigate: (section: AdminSection) => void;
}) {
  const { stats, users, sessions, ledger } = data;
  const { user } = useAuth();
  const routerNavigate = useNavigate();
  const [today] = useState(() =>
    new Date().toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: ADMIN_TIME_ZONE,
    }),
  );
  const [hello] = useState(() => greeting());
  const announcements = useAsyncData(() => services.admin.listAnnouncements(), []);
  const go = (link: string) => {
    routerNavigate({ pathname: '/admin', search: link });
    window.scrollTo({ top: 0 });
  };

  const d = useMemo(() => {
    const s = sessions ?? [];
    const u = users ?? [];
    const l = ledger ?? [];
    const revenueMonthly = revenuePerMonth(l, 6);
    const revenueDaily = revenuePerDay(l, 60);
    const bookingsDaily = bookingsPerDay(s, 60);
    const signupsDaily = signupsPerDay(u, 60);
    const finished = s.filter((x) => ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(x.status));
    const completed = s.filter((x) => x.status === 'COMPLETED');
    const completionRate = finished.length ? Math.round((completed.length / finished.length) * 100) : null;

    // Leaderboard: completed-session value per tutor, with avatar and rating.
    const byTutor = new Map<string, { id: string; name: string; avatar: string | null; value: number; count: number }>();
    for (const x of completed) {
      const row = byTutor.get(x.tutor.id) ?? { id: x.tutor.id, name: x.tutor.fullName, avatar: x.tutor.avatarUrl, value: 0, count: 0 };
      row.value += x.fee ?? 0;
      row.count += 1;
      byTutor.set(x.tutor.id, row);
    }
    const userById = new Map(u.map((x) => [x.id, x]));
    const leaders = [...byTutor.values()]
      .sort((a, b) => b.value - a.value)
      .slice(0, 5)
      .map((row) => ({ ...row, profile: userById.get(row.id) ?? null }));

    return {
      revenueMonthly,
      revenueMonthDelta: monthToDateChange(ledger ?? []),
      revenueThisMonth: revenueMonthly[revenueMonthly.length - 1]?.value ?? 0,
      revenue30: windowTotals(revenueDaily, 30),
      revenueSpark: revenueDaily.slice(-30).map((p) => p.value),
      bookings30: windowTotals(bookingsDaily, 30),
      bookingsWeek: windowTotals(bookingsDaily, 7),
      bookingsSeries: bookingsDaily.slice(-30),
      signups30: windowTotals(signupsDaily, 30),
      signupsSpark: signupsDaily.slice(-30).map((p) => p.value),
      status: statusBreakdown(s),
      signupsMonthly: signupsPerMonth(u, 6),
      subjects: topSubjects(s, 6),
      completionRate,
      completedCount: completed.length,
      finishedCount: finished.length,
      leaders,
      feed: activityFeed(u, s, l, 14),
      disputes: s.filter((x) => x.status === 'DISPUTED').length,
      stale: staleRequests(s).length,
      unverified: unverifiedTutors(u).length,
      debtors: u.filter((x) => (x.wallet?.debtBalance ?? 0) > 0).length,
      students: u.filter((x) => x.role === 'STUDENT').length,
      tutors: u.filter((x) => x.role === 'TUTOR').length,
      verifiedTutors: u.filter((x) => x.role === 'TUTOR' && x.verified).length,
      readyTutors: u.filter((x) => x.role === 'TUTOR' && !x.verified && !x.suspended && tutorVetting(x).complete).length,
      sessionCount: s.length,
      signupsAny: signupsPerMonth(u, 6).some((r) => r.values.some((v) => v > 0)),
      bookingsAny: bookingsDaily.slice(-30).some((p) => p.value > 0),
      revenueAny: revenueMonthly.some((p) => p.value > 0),
    };
  }, [sessions, users, ledger]);

  if (error && !stats) return <AdminError error={error} onRetry={onRetry} title="Could not load the dashboard" />;
  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <AdminSkeleton className="h-56 rounded-3xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <AdminSkeleton key={i} className="h-40" />
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-3">
          <AdminSkeleton className="h-80 xl:col-span-2" />
          <AdminSkeleton className="h-80" />
        </div>
      </div>
    );
  }

  // Skip the greeting name for system-style admin accounts ("TutorUG Admin", "Tutor UG Admin").
  const firstWord = user?.fullName?.trim().split(/\s+/)[0] ?? '';
  const firstName = !firstWord || /^tutor\s?ug/i.test(user?.fullName ?? '') ? 'Admin' : firstWord;

  const queue: Array<{ key: string; icon: LucideIcon; label: string; hint: string; count: number; tone: string; action: string; onClick: () => void }> = [
    {
      key: 'disputes',
      icon: AlertTriangle,
      label: 'Open disputes',
      hint: 'Fees are held until you decide',
      count: d.disputes,
      tone: 'bg-amber-50 text-amber-600 ring-amber-100',
      action: 'Review',
      onClick: () => onNavigate('disputes'),
    },
    {
      key: 'stale',
      icon: Hourglass,
      label: 'Requests unanswered 24h+',
      hint: 'Students waiting on a tutor',
      count: d.stale,
      tone: 'bg-blue-50 text-blue-600 ring-blue-100',
      action: 'View',
      onClick: () => onNavigate('sessions'),
    },
    {
      key: 'tutors',
      icon: BadgeCheck,
      label: 'Tutors to verify',
      hint: d.readyTutors ? `${d.readyTutors} ready to approve${d.unverified > d.readyTutors ? ` · ${d.unverified - d.readyTutors} incomplete` : ''}` : 'Profiles still incomplete',
      count: d.unverified,
      tone: 'bg-violet-50 text-violet-600 ring-violet-100',
      action: 'Vet',
      onClick: () => onNavigate('tutors'),
    },
    {
      key: 'debt',
      icon: WalletIcon,
      label: 'Users with penalty debt',
      hint: 'Recovered from their next earnings',
      count: d.debtors,
      tone: 'bg-rose-50 text-rose-600 ring-rose-100',
      action: 'See',
      onClick: () => onNavigate('users'),
    },
  ];
  const queueTotal = queue.reduce((s, q) => s + q.count, 0);
  const openQueue = queue.filter((q) => q.count > 0);

  // A young platform: nothing has completed and no money has moved yet.
  const fresh = d.completedCount === 0 && (stats?.totalRevenue ?? 0) === 0 && !d.revenueAny;
  const announcementCount = announcements.data?.length ?? 0;
  const steps: LaunchStep[] = [
    {
      key: 'tutor',
      label: 'First tutor signs up',
      hint: 'Tutors register from the public site; they appear under Users.',
      doneHint: `${d.tutors.toLocaleString('en-US')} tutor${d.tutors === 1 ? '' : 's'} so far`,
      done: d.tutors > 0,
      action: { label: 'Open users', onClick: () => onNavigate('users') },
    },
    {
      key: 'verify',
      label: 'Verify a tutor',
      hint: d.readyTutors
        ? `${d.readyTutors} profile${d.readyTutors === 1 ? ' is' : 's are'} complete and ready for review.`
        : d.tutors
          ? 'Profiles need a bio, subjects, a rate and availability before you can verify them.'
          : 'Waiting for the first tutor sign-up.',
      doneHint: `${d.verifiedTutors} verified tutor${d.verifiedTutors === 1 ? '' : 's'}`,
      done: d.verifiedTutors > 0,
      action: d.tutors ? { label: 'Review tutors', onClick: () => onNavigate('tutors') } : undefined,
    },
    {
      key: 'student',
      label: 'First student signs up',
      hint: 'Share the public site with students to get the first sign-up.',
      doneHint: `${d.students.toLocaleString('en-US')} student${d.students === 1 ? '' : 's'} so far`,
      done: d.students > 0,
    },
    {
      key: 'booking',
      label: 'First booking',
      hint: d.verifiedTutors ? 'Students can now find and book your verified tutors.' : 'Students book tutors with open availability; verified ones convert best.',
      doneHint: `${d.sessionCount.toLocaleString('en-US')} booking${d.sessionCount === 1 ? '' : 's'} so far`,
      done: d.sessionCount > 0,
      action: d.sessionCount ? undefined : { label: 'View sessions', onClick: () => onNavigate('sessions') },
    },
    {
      key: 'completed',
      label: 'First completed session',
      hint: 'When both sides confirm a session, the tutor is paid and the platform earns its fee.',
      doneHint: `${d.completedCount} completed`,
      done: d.completedCount > 0,
    },
    {
      key: 'announcement',
      label: 'Publish a welcome announcement',
      hint: 'Greet early users with a banner on their dashboard.',
      doneHint: `${announcementCount} announcement${announcementCount === 1 ? '' : 's'} published`,
      done: announcementCount > 0,
      action: { label: 'Compose', onClick: () => go('?section=announcements&compose=1') },
    },
  ];

  const attentionCard = (attentionClass: string) => (
        <AdminCard
          className={attentionClass}
          title="Needs attention"
          description="Work waiting for an admin"
          actions={
            queueTotal ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">
                {queueTotal} open
              </span>
            ) : undefined
          }
          bodyClassName="p-0"
        >
          {openQueue.length === 0 ? (
            <div className="flex items-center gap-3 px-5 py-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-slate-900">All clear</p>
                <p className="text-xs text-slate-500">No disputes, stuck requests, tutors to review or penalty debt.</p>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {openQueue.map((q) => {
                const Icon = q.icon;
                return (
                  <li key={q.key} className="flex items-center gap-3 px-5 py-3.5">
                    <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1', q.tone)}>
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900">{q.label}</p>
                      <p className="truncate text-xs text-slate-500">{q.hint}</p>
                    </div>
                    <span className="text-lg font-semibold tabular-nums text-slate-900">{q.count}</span>
                    <AdminButton size="sm" variant="primary" onClick={q.onClick}>
                      {q.action}
                    </AdminButton>
                  </li>
                );
              })}
            </ul>
          )}
          {attention.length > 0 ? (
            <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">Most recent</p>
              <ul className="space-y-1">
                {attention.slice(0, 6).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => go(item.link)}
                      className="group flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-white"
                    >
                      <span className="min-w-0 flex-1 truncate">{item.title}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-[#2563eb]" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </AdminCard>
  );
  const activityCard = (activityClass: string) => (
        <AdminCard className={activityClass} title="Live activity" description="Latest sign-ups, bookings and ledger entries" bodyClassName="p-0">
          {d.feed.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-slate-500">No activity yet.</p>
          ) : (
            <ol className="admin-scroll max-h-[360px] overflow-y-auto px-5 py-2">
              {d.feed.map((item, i) => {
                const meta = ACTIVITY_META[item.kind];
                const Icon = meta.icon;
                return (
                  <li key={item.id} className="relative flex gap-3 py-2.5">
                    {i < d.feed.length - 1 ? (
                      <span className="absolute left-[15px] top-11 h-[calc(100%-2rem)] w-px bg-slate-200" aria-hidden="true" />
                    ) : null}
                    <span className={cn('relative grid h-8 w-8 shrink-0 place-items-center rounded-full ring-1', meta.className)}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      {item.link ? (
                        <button
                          type="button"
                          onClick={() => go(item.link!)}
                          className="block max-w-full truncate text-left text-sm font-medium text-slate-900 hover:text-[#2563eb]"
                        >
                          {item.title}
                        </button>
                      ) : (
                        <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                      )}
                      <p className="truncate text-xs text-slate-500">{item.detail}</p>
                    </div>
                    <time dateTime={item.at} title={absoluteTime(item.at)} className="shrink-0 pt-0.5 text-xs text-slate-400 tabular-nums">
                      {relativeTime(item.at)}
                    </time>
                  </li>
                );
              })}
            </ol>
          )}
        </AdminCard>
  );

  return (
    <div className="space-y-6">
      {/* ── hero band ── */}
      <section className="admin-hero rounded-3xl p-6 text-white shadow-[0_24px_48px_-24px_rgba(37,99,235,0.7)] sm:p-8">
        <div className="relative z-10 flex flex-col gap-8 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium text-blue-50 ring-1 ring-white/20 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {today}
            </p>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {hello}, {firstName}
            </h2>
            <p className="mt-1.5 text-sm text-blue-100/90">
              {fresh
                ? `Tutor UG is just getting started — ${steps.filter((x) => x.done).length} of ${steps.length} launch steps done.${queueTotal ? ` ${queueTotal} item${queueTotal === 1 ? '' : 's'} need${queueTotal === 1 ? 's' : ''} you.` : ''}`
                : queueTotal === 0
                  ? 'Everything is running smoothly. Nothing needs your attention right now.'
                  : `${queueTotal} item${queueTotal === 1 ? '' : 's'} need${queueTotal === 1 ? 's' : ''} your attention today.`}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <HeroButton icon={Megaphone} onClick={() => go('?section=announcements&compose=1')}>
                Publish announcement
              </HeroButton>
              {d.disputes ? (
                <HeroButton icon={AlertTriangle} onClick={() => onNavigate('disputes')}>
                  Disputes ({d.disputes})
                </HeroButton>
              ) : null}
              <HeroButton icon={BadgeCheck} onClick={() => onNavigate('tutors')}>
                Verify tutors{d.unverified ? ` (${d.unverified})` : ''}
              </HeroButton>
              {fresh ? null : (
                <HeroButton icon={Landmark} onClick={() => onNavigate('revenue')}>
                  Withdraw funds
                </HeroButton>
              )}
            </div>
          </div>
          {fresh ? null : (
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:min-w-[560px]">
            <HeroStat
              label="Revenue this month"
              value={formatUGX(d.revenueThisMonth)}
              hint={d.revenueMonthDelta === null ? 'Fees and penalty shares' : `${d.revenueMonthDelta >= 0 ? '+' : '−'}${Math.abs(d.revenueMonthDelta).toFixed(0)}% vs same days last month`}
            />
            <HeroStat
              label="Bookings this week"
              value={d.bookingsWeek.current.toLocaleString('en-US')}
              hint={d.bookingsWeek.delta === null ? 'Last 7 days' : `${d.bookingsWeek.delta >= 0 ? '+' : '−'}${Math.abs(d.bookingsWeek.delta).toFixed(0)}% vs previous 7 days`}
            />
            <HeroStat label="Held in escrow" value={formatUGX(stats?.pendingEscrow ?? 0)} hint="Paid, not yet settled" />
          </dl>
          )}
        </div>
      </section>

      {fresh ? (
        <>
          <div className="grid gap-4 xl:grid-cols-5">
            <GettingStarted className="xl:col-span-3" steps={steps} />
            {attentionCard('self-start xl:col-span-2')}
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-5">
            {d.feed.length ? activityCard('xl:col-span-3') : null}
            <div className={cn('grid content-start gap-4', d.feed.length ? 'xl:col-span-2' : 'md:grid-cols-2 xl:col-span-5')}>
              {d.signupsAny ? (
                <ChartCard
                  title="New sign-ups"
                  subtitle="Students and tutors per month"
                  table={[['Month', 'Students', 'Tutors'], ...d.signupsMonthly.map((r) => [r.label, ...r.values])]}
                >
                  <GroupedColumnChart rows={d.signupsMonthly} series={['Students', 'Tutors']} height={180} />
                </ChartCard>
              ) : null}
              <section className="admin-card flex items-start gap-3 p-5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500 ring-1 ring-slate-200">
                  <LineChartIcon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold tracking-tight text-slate-900">Insights unlock as activity grows</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Revenue trends, bookings per day, the subject mix and the top-tutor leaderboard appear here after the first completed session.
                    {d.sessionCount ? ` ${d.sessionCount} booking${d.sessionCount === 1 ? ' is' : 's are'} under way.` : ''}
                  </p>
                </div>
              </section>
            </div>
          </div>
        </>
      ) : (
        <>
      {/* ── KPI cards ── */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Revenue, last 30 days"
          value={formatUGX(d.revenue30.current)}
          delta={d.revenue30.delta === null ? null : { value: d.revenue30.delta, period: 'prior 30 days' }}
          hint={`${formatUGX(stats?.totalRevenue ?? 0)} all time`}
          icon={Banknote}
          iconTone="emerald"
          trend={<Sparkline values={d.revenueSpark} color={SERIES[2]} />}
          onClick={() => onNavigate('revenue')}
        />
        <StatTile
          label="Bookings, last 30 days"
          value={d.bookings30.current.toLocaleString('en-US')}
          delta={d.bookings30.delta === null ? null : { value: d.bookings30.delta, period: 'prior 30 days' }}
          hint={`${(stats?.totalSessions ?? 0).toLocaleString('en-US')} sessions all time`}
          icon={CalendarCheck}
          trend={<Sparkline values={d.bookingsSeries.map((p) => p.value)} />}
          onClick={() => onNavigate('sessions')}
        />
        <StatTile
          label="New users, last 30 days"
          value={d.signups30.current.toLocaleString('en-US')}
          delta={d.signups30.delta === null ? null : { value: d.signups30.delta, period: 'prior 30 days' }}
          hint={`${d.students.toLocaleString('en-US')} students · ${d.tutors.toLocaleString('en-US')} tutors`}
          icon={Users}
          iconTone="violet"
          trend={<Sparkline values={d.signupsSpark} color="#7c3aed" />}
          onClick={() => onNavigate('users')}
        />
        <StatTile
          label="Completion rate"
          value={d.completionRate === null ? '—' : `${d.completionRate}%`}
          hint={`${d.completedCount} of ${d.finishedCount} finished sessions completed`}
          icon={Gauge}
          iconTone="amber"
          trend={
            d.completionRate === null ? undefined : (
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2563eb] to-[#7c3aed]"
                  style={{ width: `${d.completionRate}%` }}
                />
              </div>
            )
          }
        />
      </div>

      {/* ── attention + activity ── */}
      <div className="grid gap-4 xl:grid-cols-5">
        {attentionCard('self-start xl:col-span-2')}
        {activityCard('xl:col-span-3')}
      </div>

      {/* ── charts ── */}
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Revenue by month"
          empty={!d.revenueAny}
          subtitle="Platform fees and penalty shares, last 6 months (UGX)"
          table={[['Month', 'Revenue (UGX)'], ...d.revenueMonthly.map((p) => [p.label, p.value.toLocaleString('en-US')])]}
        >
          <ColumnChart points={d.revenueMonthly} format={ugx} height={240} emptyMessage="No revenue yet — it appears when sessions complete" />
        </ChartCard>
        <ChartCard
          title="Sessions by status"
          empty={d.sessionCount === 0}
          subtitle={`${(sessions ?? []).length.toLocaleString('en-US')} sessions in total`}
          table={[['Status', 'Sessions'], ...d.status.map((p) => [p.label, p.value])]}
        >
          <SegmentedBar parts={d.status} />
        </ChartCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="New bookings per day"
          empty={!d.bookingsAny}
          subtitle="Session requests over the last 30 days"
          table={[['Day', 'Bookings'], ...d.bookingsSeries.map((p) => [p.label, p.value])]}
        >
          <LineChart points={d.bookingsSeries} emptyMessage="No bookings in the last 30 days" />
        </ChartCard>
        <ChartCard
          title="New sign-ups"
          empty={!d.signupsAny}
          subtitle="Students and tutors per month"
          table={[['Month', 'Students', 'Tutors'], ...d.signupsMonthly.map((r) => [r.label, ...r.values])]}
        >
          <GroupedColumnChart rows={d.signupsMonthly} series={['Students', 'Tutors']} emptyMessage="No sign-ups in the last 6 months" />
        </ChartCard>
      </div>

      {/* ── leaderboard + subject mix ── */}
      <div className="grid gap-4 xl:grid-cols-2">
        <AdminCard
          title={
            <span className="inline-flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
              Top tutors
            </span>
          }
          description="Ranked by the value of completed sessions"
          bodyClassName="p-0"
        >
          {d.leaders.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-slate-500">No completed sessions yet.</p>
          ) : (
            <ol className="divide-y divide-slate-100">
              {d.leaders.map((t, i) => {
                const max = d.leaders[0].value || 1;
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => go(`?section=users&user=${t.id}`)}
                      className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-slate-50"
                    >
                      <span
                        className={cn(
                          'grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums',
                          i === 0 ? 'bg-amber-100 text-amber-700' : i === 1 ? 'bg-slate-200 text-slate-700' : i === 2 ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-500',
                        )}
                      >
                        {i + 1}
                      </span>
                      <Avatar name={t.name} src={t.avatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-900">
                          <span className="truncate">{t.name}</span>
                          {t.profile?.verified ? (
                            <BadgeCheck className="h-4 w-4 shrink-0 text-[#2563eb]" aria-label="Verified" />
                          ) : null}
                        </p>
                        <div className="mt-1 h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                          <div className="h-full rounded-full" style={{ width: `${(t.value / max) * 100}%`, background: SERIES[0] }} />
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-slate-900 tabular-nums">{ugxShort(t.value)}</p>
                        <p className="flex items-center justify-end gap-1 text-xs text-slate-500">
                          {t.count} session{t.count === 1 ? '' : 's'}
                          {t.profile?.tutor?.rating ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                              <span className="tabular-nums">{t.profile.tutor.rating.toFixed(1)}</span>
                            </>
                          ) : null}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </AdminCard>
        <ChartCard
          title="Subject mix"
          empty={d.subjects.length === 0}
          subtitle="Most-booked subjects, all statuses"
          table={[['Subject', 'Sessions'], ...d.subjects.map((i) => [i.label, i.value])]}
        >
          <RankedBars items={d.subjects} emptyMessage="No bookings yet" color={SERIES[1]} />
        </ChartCard>
      </div>
        </>
      )}
    </div>
  );
}

function HeroButton({ icon: Icon, onClick, children }: { icon: LucideIcon; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-9 items-center gap-2 rounded-xl bg-white/15 px-3.5 text-sm font-medium text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/25"
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {children}
    </button>
  );
}

function HeroStat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur">
      <dt className="text-xs font-medium text-blue-100">{label}</dt>
      <dd className={cn('mt-1 text-xl tracking-tight tabular-nums sm:text-2xl', /^(UGX )?0$/.test(value) ? 'font-medium text-white/60' : 'font-semibold')}>{value}</dd>
      <dd className="mt-0.5 text-xs text-blue-100/80">{hint}</dd>
    </div>
  );
}
