import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BookOpen, Calendar, CheckCircle2,
  Clock, DollarSign, Smartphone, TrendingUp, Users, Wallet, Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { AssessmentPrompt } from '@/components/tutor/AssessmentPrompt';
import { SessionActions } from '@/components/session/SessionActions';
import { LoadError } from '@/components/ui/LoadError';
import { useAuth } from '@/context/AuthContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { PLATFORM_FEE_PERCENT } from '@/app/config';
import { firstName, formatDayLabel, formatTime, formatUGX } from '@/utils/format';
import { isUpcoming } from '@/utils/sessionPermissions';
import type { Session } from '@/types';

function timeGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function timeUntil(dateStr: string): string {
  const diff = new Date(dateStr).getTime() - Date.now();
  if (diff < 0) return 'Now';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `in ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `in ${days} day${days !== 1 ? 's' : ''}`;
}

function isToday(dateStr: string) {
  const d = new Date(dateStr);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

function isTomorrow(dateStr: string) {
  const d = new Date(dateStr);
  const tom = new Date(); tom.setDate(tom.getDate() + 1);
  return d.getFullYear() === tom.getFullYear() && d.getMonth() === tom.getMonth() && d.getDate() === tom.getDate();
}

export function TutorDashboardNew() {
  const { user } = useAuth();
  const sessionsState = useAsyncData(() => services.sessions.listMine(), []);
  const walletState = useAsyncData(() => services.wallet.getWallet(), []);

  const sessions = useMemo<Session[]>(() => sessionsState.data ?? [], [sessionsState.data]);
  const upcoming = useMemo(
    () => sessions.filter(isUpcoming).sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    [sessions],
  );

  const greetingName = firstName(user?.fullName);
  const pending = sessions.filter((s) => s.status === 'REQUESTED');
  const completedCount = sessions.filter((s) => s.status === 'COMPLETED').length;

  const nextSession = upcoming[0] ?? null;
  const isNextSoon = nextSession && (isToday(nextSession.scheduledAt) || isTomorrow(nextSession.scheduledAt));

  // Captured once on mount: render stays pure and the month is stable.
  const [mountedAt] = useState(() => new Date());
  const thisMonthEarnings = useMemo(() => {
    const d = mountedAt;
    const year = d.getFullYear();
    const month = d.getMonth();
    return sessions
      .filter((s) => {
        if (s.status !== 'COMPLETED') return false;
        const sd = new Date(s.scheduledAt);
        return sd.getFullYear() === year && sd.getMonth() === month;
      })
      .reduce((sum, s) => {
        const net = Math.round(((s.fee ?? 0) * (100 - PLATFORM_FEE_PERCENT)) / 100);
        return sum + net;
      }, 0);
  }, [sessions, mountedAt]);

  const recentActivity = useMemo(() => {
    return [...sessions]
      .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime())
      .slice(0, 4)
      .map((s) => ({
        id: s.id,
        icon: s.status === 'COMPLETED' ? CheckCircle2 : s.status === 'REQUESTED' ? Users : Calendar,
        tint: s.status === 'COMPLETED' ? 'emerald' : s.status === 'REQUESTED' ? 'amber' : 'cobalt',
        text: s.status === 'COMPLETED'
          ? `Completed ${s.subject} with ${s.student?.fullName} · ${formatUGX(s.fee ?? 0)} earned`
          : s.status === 'REQUESTED'
          ? `New request: ${s.subject} from ${s.student?.fullName}`
          : `${s.subject} session with ${s.student?.fullName}`,
        time: new Date(s.scheduledAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      }));
  }, [sessions]);

  const confirmedUpcoming = upcoming.filter((s) => s.status === 'ACCEPTED');
  const goal = 100000;
  const goalPct = Math.min((thisMonthEarnings / goal) * 100, 100);
  const handleUpdated = (updated: Session) => {
    sessionsState.setData((current) => (current ?? []).map((s) => (s.id === updated.id ? updated : s)));
  };

  if (sessionsState.error && !sessionsState.data) {
    return (
      <AppShell title="Tutor Dashboard">
        <LoadError title="We could not load your dashboard" error={sessionsState.error} onRetry={sessionsState.reload} />
      </AppShell>
    );
  }

  const stats = [
    { label: 'Pending requests', value: String(pending.length), icon: Users, tint: 'amber', sub: pending.length > 0 ? 'Needs response' : 'All clear' },
    { label: 'Upcoming sessions', value: String(upcoming.length), icon: Calendar, tint: 'cobalt', sub: upcoming.length > 0 ? `Next: ${timeUntil(upcoming[0]?.scheduledAt)}` : 'None scheduled' },
    { label: 'Sessions completed', value: String(completedCount), icon: BookOpen, tint: 'emerald', sub: completedCount > 0 ? 'Great work!' : 'Accept requests' },
    { label: 'This month', value: formatUGX(thisMonthEarnings), icon: DollarSign, tint: 'volt', sub: `After ${PLATFORM_FEE_PERCENT}% TutorUG fee` },
  ];

  return (
    <AppShell title="Tutor Dashboard">
      <div className="space-y-8">
        {/* Hero: greeting + earnings focus */}
        <section className="hero-panel p-6 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-[1fr_minmax(0,22rem)] lg:items-center">
            <div className="min-w-0">
              <p className="eyebrow">{timeGreeting()}, tutor</p>
              <h2 className="mt-3 break-words font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                Hello, {greetingName} <span aria-hidden="true">👋</span>
              </h2>
              <p className="mt-3 max-w-lg text-sm text-white/75 sm:text-base">
                {pending.length > 0
                  ? `You have ${pending.length} pending request${pending.length !== 1 ? 's' : ''} waiting for your response.`
                  : `You have ${upcoming.length} upcoming session${upcoming.length !== 1 ? 's' : ''}. Keep teaching!`}
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <ButtonLink to="/sessions" size="lg" leftIcon={Users}>
                  {pending.length > 0 ? `${pending.length} Request${pending.length !== 1 ? 's' : ''}` : 'Sessions'}
                </ButtonLink>
                <ButtonLink
                  to="/tutor/availability"
                  size="lg"
                  variant="outline"
                  leftIcon={Clock}
                  className="border-white/30 bg-white/10 text-white hover:border-white/50 hover:bg-white/15"
                >
                  Set availability
                </ButtonLink>
              </div>
            </div>

            <div className="min-w-0 rounded-2xl border border-white/15 bg-night-950/35 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-white/80">Monthly earnings</p>
                <span className="icon-tile icon-tile-volt h-9 w-9 rounded-xl"><TrendingUp className="h-4 w-4" aria-hidden="true" /></span>
              </div>
              <p className="num mt-2 font-display text-4xl font-extrabold tracking-tight text-white">{formatUGX(thisMonthEarnings)}</p>
              <div
                className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/10"
                role="progressbar"
                aria-label="Progress to monthly goal"
                aria-valuemin={0}
                aria-valuemax={goal}
                aria-valuenow={Math.min(thisMonthEarnings, goal)}
              >
                <div className="h-full rounded-full bg-gradient-to-r from-volt-500 to-volt-300 transition-all duration-300" style={{ width: `${goalPct}%` }} />
              </div>
              <p className="mt-2 text-xs text-white/65">
                {thisMonthEarnings >= goal ? '🎉 Goal reached!' : `${formatUGX(Math.max(0, goal - thisMonthEarnings))} to UGX 100k goal`}
              </p>
              {walletState.data && (
                <Link
                  to="/wallet"
                  className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 text-sm transition hover:border-white/25 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-volt-400"
                >
                  <span className="flex items-center gap-2 text-white/75"><Wallet className="h-4 w-4" aria-hidden="true" /> Available</span>
                  <span className="num font-display font-bold text-volt-400">{formatUGX(walletState.data.availableBalance)}</span>
                </Link>
              )}
            </div>
          </div>
        </section>

        <AssessmentPrompt />

        {/* Next session spotlight */}
        {isNextSoon && nextSession && (
          <div className="glass ring-gradient flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-volt-400 text-night-950 shadow-[0_10px_30px_-10px_rgba(212,255,36,0.8)]">
                <Zap className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wider text-volt-400">
                  {isToday(nextSession.scheduledAt) ? 'Teaching today' : 'Teaching tomorrow'}
                </p>
                <p className="truncate font-display text-lg font-bold text-white">
                  {nextSession.subject} · {nextSession.student?.fullName}
                </p>
                <p className="text-xs text-white/60">
                  {new Date(nextSession.scheduledAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · {timeUntil(nextSession.scheduledAt)}
                </p>
              </div>
            </div>
            <ButtonLink to={`/sessions/${nextSession.id}`} rightIcon={ArrowRight} className="shrink-0">
              View
            </ButtonLink>
          </div>
        )}

        {/* Stat cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="glass min-w-0 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold text-white/60 sm:text-sm">{stat.label}</p>
                <span className={`icon-tile icon-tile-${stat.tint} h-9 w-9 rounded-xl sm:h-10 sm:w-10`}>
                  <stat.icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                </span>
              </div>
              <p className="num mt-2 truncate font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">{stat.value}</p>
              <p className="mt-1 truncate text-xs text-white/55">{stat.sub}</p>
            </div>
          ))}
        </div>

        <div className="grid min-w-0 gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-8 lg:col-span-2">
            {/* Session requests — actionable */}
            <section aria-labelledby="dash-requests">
              <div className="mb-4 flex items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">Needs your answer</p>
                  <h3 id="dash-requests" className="mt-1.5 font-display text-xl font-bold text-white">Session requests</h3>
                </div>
                <Link to="/sessions" className="inline-flex items-center gap-1 text-sm font-bold text-volt-400 transition hover:text-volt-300">
                  View all <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              {sessionsState.loading && !sessionsState.data ? (
                <div className="space-y-3">
                  {[0, 1].map((i) => <div key={i} className="shimmer h-28 rounded-[1.25rem]" />)}
                </div>
              ) : pending.length === 0 ? (
                <div className="glass flex flex-col items-center px-6 py-10 text-center">
                  <span className="icon-tile icon-tile-emerald h-12 w-12 rounded-2xl"><CheckCircle2 className="h-5 w-5" aria-hidden="true" /></span>
                  <p className="mt-3 font-semibold text-white">No pending requests</p>
                  <p className="mt-1 text-sm text-white/60">New requests will appear here</p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {pending.slice(0, 3).map((session) => (
                    <li key={session.id} className="glass relative overflow-hidden p-4 sm:p-5">
                      <span className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-amber-300 to-amber-500/40" aria-hidden="true" />
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                          <Avatar name={session.student?.fullName ?? 'Student'} src={session.student?.avatarUrl} size="md" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate font-bold text-white">{session.student?.fullName}</p>
                              <Badge tone="pending" icon={<Clock className="h-3 w-3" aria-hidden="true" />}>Pending</Badge>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/60">
                              <span className="tag">{session.subject}</span>
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                                {new Date(session.scheduledAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                                {' · '}
                                {new Date(session.scheduledAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              {session.fee ? <span className="num font-semibold text-white/80">{formatUGX(session.fee)}</span> : null}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                          <SessionActions session={session} onUpdated={handleUpdated} compact />
                          <Link
                            to={`/sessions/${session.id}`}
                            className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-semibold text-white/65 transition hover:bg-white/5 hover:text-white"
                            aria-label={`Details for request from ${session.student?.fullName ?? 'student'}`}
                          >
                            Details <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </li>
                  ))}
                  {pending.length > 3 && (
                    <li>
                      <Link to="/sessions" className="glass glass-hover flex items-center justify-center gap-2 p-4 text-sm font-semibold text-volt-400">
                        View {pending.length - 3} more <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </li>
                  )}
                </ul>
              )}
            </section>

            {/* Upcoming confirmed sessions */}
            {confirmedUpcoming.length > 0 && (
              <section aria-labelledby="dash-upcoming">
                <div className="mb-4">
                  <p className="eyebrow">Your calendar</p>
                  <h3 id="dash-upcoming" className="mt-1.5 font-display text-xl font-bold text-white">Upcoming sessions</h3>
                </div>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {confirmedUpcoming.slice(0, 4).map((session) => (
                    <li key={session.id}>
                      <Link to={`/sessions/${session.id}`} className="glass glass-hover flex items-center gap-3.5 p-4">
                        <Avatar name={session.student?.fullName ?? 'Student'} src={session.student?.avatarUrl} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-white">{session.student?.fullName}</p>
                          <p className="truncate text-xs text-white/60">{session.subject}</p>
                        </div>
                        <div className="shrink-0 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-center">
                          <p className="text-[0.65rem] font-bold uppercase tracking-wider text-cobalt-200">{formatDayLabel(session.scheduledAt)}</p>
                          <p className="num font-display text-sm font-bold text-white">{formatTime(session.scheduledAt)}</p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Recent activity */}
            {recentActivity.length > 0 && (
              <section aria-labelledby="dash-activity">
                <p className="eyebrow">Latest</p>
                <h3 id="dash-activity" className="mb-4 mt-1.5 font-display text-xl font-bold text-white">Recent activity</h3>
                <ol className="glass overflow-hidden">
                  {recentActivity.map((item, idx) => (
                    <li key={item.id} className={`flex items-center gap-3 px-5 py-3.5 ${idx > 0 ? 'border-t border-white/[0.06]' : ''}`}>
                      <span className={`icon-tile icon-tile-${item.tint} h-8 w-8 rounded-lg`}>
                        <item.icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <p className="min-w-0 flex-1 truncate text-sm text-white/75">{item.text}</p>
                      <p className="shrink-0 text-xs text-white/50">{item.time}</p>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>

          {/* Contextual quick actions */}
          <aside className="min-w-0" aria-labelledby="dash-quick">
            <p className="eyebrow">Shortcuts</p>
            <h3 id="dash-quick" className="mb-4 mt-1.5 font-display text-xl font-bold text-white">Quick actions</h3>
            <div className="space-y-3">
              <Link
                to="/tutor/profile/edit"
                className="btn-sheen flex items-center gap-4 rounded-[1.25rem] bg-gradient-to-br from-volt-300 to-volt-400 p-5 text-night-950 shadow-[0_18px_40px_-20px_rgba(212,255,36,0.8)] transition hover:-translate-y-0.5"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-night-950/10">
                  <TrendingUp className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">Complete profile</p>
                  <p className="text-xs text-night-950/65">Add course units & rate</p>
                </div>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              {[
                { to: '/sessions', icon: Calendar, tint: 'cobalt', label: 'Manage sessions', sub: `${pending.length} pending · ${upcoming.length} upcoming` },
                { to: '/tutor/availability', icon: Clock, tint: 'violet', label: 'Set availability', sub: 'Update your schedule' },
                {
                  to: '/wallet',
                  icon: Wallet,
                  tint: 'emerald',
                  label: 'Wallet & withdrawals',
                  sub: walletState.data ? `${formatUGX(walletState.data.availableBalance)} available` : 'Top up or withdraw',
                },
              ].map(({ to, icon: Icon, tint, label, sub }) => (
                <Link key={to} to={to} className="glass glass-hover group flex items-center gap-4 p-4">
                  <span className={`icon-tile icon-tile-${tint} h-10 w-10 rounded-xl`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">{label}</p>
                    <p className="truncate text-xs text-white/55">{sub}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-white/40 transition group-hover:translate-x-0.5 group-hover:text-white" aria-hidden="true" />
                </Link>
              ))}
            </div>

            <div className="glass mt-4 flex gap-3 p-4">
              <span className="icon-tile icon-tile-amber h-9 w-9 rounded-xl"><Smartphone className="h-4 w-4" aria-hidden="true" /></span>
              <div>
                <p className="text-sm font-bold text-white">MoMo payments</p>
                <p className="mt-1 text-xs text-white/60">Earnings land in your wallet the same day a session is marked complete.</p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
