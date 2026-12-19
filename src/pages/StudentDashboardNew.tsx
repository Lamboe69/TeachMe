import { useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft, ArrowRight, ArrowUpRight, BookOpen, Calendar, CalendarPlus,
  CheckCircle2, Clock, Flame, Hourglass, Search, ShieldCheck, Sparkles, Star, TrendingUp, User, Wallet, XCircle, Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { LoadError } from '@/components/ui/LoadError';
import { GettingStarted } from '@/components/dashboard/GettingStarted';
import { Avatar } from '@/components/ui/Avatar';
import { SessionDateBlock } from '@/components/session/SessionCard';
import { SessionStatusBadge } from '@/components/session/SessionStatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { sessionIcsFilename, sessionIcsHref } from '@/utils/calendar';
import { firstName, formatDuration, formatRating, formatTime, formatUGX } from '@/utils/format';
import { isUpcoming } from '@/utils/sessionPermissions';
import type { Session, WalletTransaction } from '@/types';

const WEEKLY_GOAL_HOURS = 5;

const TILE: Record<Tint | 'muted', string> = {
  cobalt: 'icon-tile icon-tile-cobalt',
  volt: 'icon-tile icon-tile-volt',
  emerald: 'icon-tile icon-tile-emerald',
  amber: 'icon-tile icon-tile-amber',
  rose: 'icon-tile icon-tile-rose',
  violet: 'icon-tile icon-tile-violet',
  muted: 'icon-tile bg-white/5 text-white/50',
};

/** Eyebrow + display-font section title, with an optional trailing link. */
function SectionHeading({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="eyebrow">{eyebrow}</p>
        <h3 className="mt-1 font-display text-xl font-bold tracking-tight text-white">{title}</h3>
      </div>
      {action}
    </div>
  );
}

function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="group inline-flex shrink-0 items-center gap-1 rounded-lg py-1 text-sm font-semibold text-volt-400 transition hover:text-volt-300"
    >
      {children}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}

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

/** Monday 00:00 of the week containing `date`. */
function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function weekKey(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  const s = startOfWeek(d);
  return `${s.getFullYear()}-${s.getMonth()}-${s.getDate()}`;
}

function isThisWeek(dateStr: string): boolean {
  return weekKey(dateStr) === weekKey(new Date());
}

function hoursOf(sessions: Session[]): number {
  return sessions.reduce((total, s) => total + (s.durationMinutes ?? 60) / 60, 0);
}

/** Consecutive weeks (ending this week or last) that include a completed session. */
function learningStreak(completed: Session[]): number {
  if (completed.length === 0) return 0;
  const weeks = new Set(completed.map((s) => weekKey(s.scheduledAt)));
  let cursor = startOfWeek(new Date());
  if (!weeks.has(weekKey(cursor))) {
    cursor = new Date(cursor);
    cursor.setDate(cursor.getDate() - 7);
  }
  let count = 0;
  while (weeks.has(weekKey(cursor))) {
    count += 1;
    cursor = new Date(cursor);
    cursor.setDate(cursor.getDate() - 7);
  }
  return count;
}

type Tint = 'cobalt' | 'volt' | 'emerald' | 'amber' | 'rose' | 'violet';

interface ActivityItem {
  id: string;
  icon: typeof CheckCircle2;
  tint: Tint | 'muted';
  text: string;
  time: string;
  at: number;
}

function shortDate(value: string): string {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** A merged, chronological feed of past session events and wallet movements. */
function buildActivity(sessions: Session[], transactions: WalletTransaction[]): ActivityItem[] {
  const items: ActivityItem[] = [];
  const now = Date.now();

  sessions.forEach((s) => {
    const at = new Date(s.scheduledAt).getTime();
    if (!Number.isFinite(at)) return;
    const time = shortDate(s.scheduledAt);
    if (s.status === 'COMPLETED') {
      items.push({ id: s.id, icon: CheckCircle2, tint: 'emerald', text: `Completed ${s.subject} with ${s.tutor?.fullName}`, time, at });
    } else if (s.status === 'CANCELLED') {
      items.push({ id: s.id, icon: XCircle, tint: 'rose', text: `Cancelled ${s.subject} session with ${s.tutor?.fullName}`, time, at });
    } else if (s.status === 'REJECTED') {
      items.push({ id: s.id, icon: XCircle, tint: 'rose', text: `${s.subject} request was declined`, time, at });
    } else if (at < now) {
      items.push({ id: s.id, icon: Clock, tint: 'muted', text: `${s.subject} session with ${s.tutor?.fullName}`, time, at });
    }
  });

  transactions.forEach((tx) => {
    const at = new Date(tx.createdAt ?? 0).getTime();
    if (!Number.isFinite(at) || !tx.createdAt) return;
    const time = shortDate(tx.createdAt);
    if (tx.type === 'TOP_UP') {
      items.push({ id: tx.id, icon: ArrowDownLeft, tint: 'volt', text: `Topped up wallet ${formatUGX(tx.amount)}`, time, at });
    } else if (tx.type === 'WITHDRAWAL') {
      items.push({ id: tx.id, icon: ArrowUpRight, tint: 'amber', text: `Withdrew ${formatUGX(Math.abs(tx.amount))} to mobile money`, time, at });
    } else if (tx.type === 'SESSION_PAYMENT' || tx.type === 'REFUND') {
      items.push({ id: tx.id, icon: Wallet, tint: 'cobalt', text: tx.description, time, at });
    }
  });

  return items.sort((a, b) => b.at - a.at).slice(0, 6);
}

export function StudentDashboardNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const query = searchTerm.trim();
    navigate(query ? `/tutors?search=${encodeURIComponent(query)}` : '/tutors');
  };

  const sessionsState = useAsyncData(() => services.sessions.listMine(), []);
  const walletState = useAsyncData(() => services.wallet.getWallet(), []);
  const transactionsState = useAsyncData(() => services.wallet.listTransactions(), []);
  const tutorsState = useAsyncData(() => services.tutors.list({ size: 12 }), []);

  const sessions = useMemo<Session[]>(() => sessionsState.data ?? [], [sessionsState.data]);
  const transactions = useMemo<WalletTransaction[]>(() => transactionsState.data ?? [], [transactionsState.data]);

  const upcoming = useMemo(
    () => sessions.filter(isUpcoming).sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    [sessions],
  );
  const pendingRequests = useMemo(() => sessions.filter((s) => s.status === 'REQUESTED'), [sessions]);
  const completed = useMemo(() => sessions.filter((s) => s.status === 'COMPLETED'), [sessions]);
  const reviewable = useMemo(() => completed.filter((s) => !s.hasReview), [completed]);

  const nextSession = upcoming[0] ?? null;
  const isNextSoon = nextSession && (isToday(nextSession.scheduledAt) || isTomorrow(nextSession.scheduledAt));

  const greetingName = firstName(user?.fullName);
  const hoursLearned = Math.round(hoursOf(completed));
  const activeTutors = new Set(completed.map((s) => s.tutor?.id).filter(Boolean)).size;
  const weeklyHours = Math.round(hoursOf(completed.filter((s) => isThisWeek(s.scheduledAt))));
  const streak = learningStreak(completed);

  const activity = useMemo(() => buildActivity(sessions, transactions), [sessions, transactions]);

  const subjectStats = useMemo(() => {
    const map = new Map<string, { hours: number; count: number }>();
    completed.forEach((s) => {
      const entry = map.get(s.subject) ?? { hours: 0, count: 0 };
      entry.hours += (s.durationMinutes ?? 60) / 60;
      entry.count += 1;
      map.set(s.subject, entry);
    });
    return Array.from(map.entries())
      .map(([subject, value]) => ({ subject, hours: Math.round(value.hours * 10) / 10, count: value.count }))
      .sort((a, b) => b.hours - a.hours);
  }, [completed]);
  const maxSubjectHours = subjectStats[0]?.hours ?? 1;

  const booked = useMemo(
    () => sessions.filter((s) => s.status === 'COMPLETED' || s.status === 'ACCEPTED' || s.status === 'REQUESTED'),
    [sessions],
  );
  const totalInvested = booked.reduce((total, s) => total + (s.fee ?? 0), 0);
  const avgFee = booked.length ? Math.round(totalInvested / booked.length) : 0;

  const recommended = useMemo(() => {
    const all = tutorsState.data?.content ?? [];
    const workedWith = new Set(sessions.map((s) => s.tutor?.id));
    const studied = new Set(sessions.map((s) => s.subject.toLowerCase()));
    const pool = all.filter((t) => !workedWith.has(t.id));
    const preferred = pool.filter((t) => t.subjects.some((subject) => studied.has(subject.toLowerCase())));
    const chosen = preferred.length > 0 ? preferred : pool;
    return [...chosen].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 3);
  }, [tutorsState.data, sessions]);

  const loading = sessionsState.loading && !sessionsState.data;
  // Surface failures instead of rendering zeros that look like "no activity".
  const loadError = sessionsState.error ?? walletState.error ?? transactionsState.error;
  const retryLoad = () => {
    sessionsState.reload();
    walletState.reload();
    transactionsState.reload();
  };

  const stats: { label: string; value: number; icon: typeof Calendar; tint: Tint; sub: string }[] = [
    { label: 'Upcoming', value: upcoming.length, icon: Calendar, tint: 'cobalt', sub: upcoming.length > 0 ? `Next: ${timeUntil(upcoming[0].scheduledAt)}` : 'None scheduled' },
    { label: 'Completed', value: completed.length, icon: CheckCircle2, tint: 'emerald', sub: completed.length > 0 ? 'Keep it up!' : 'Book your first' },
    { label: 'Hours learned', value: hoursLearned, icon: Clock, tint: 'violet', sub: weeklyHours > 0 ? `${weeklyHours}h this week` : 'Goal: 5 hrs/week' },
    { label: 'Tutors worked with', value: activeTutors, icon: Star, tint: 'amber', sub: activeTutors > 0 ? 'Across subjects' : 'Find your first' },
  ];

  const goalProgress = Math.min(weeklyHours / WEEKLY_GOAL_HOURS, 1);
  const ringRadius = 30;
  const ringLength = 2 * Math.PI * ringRadius;
  const lowBalance = !!walletState.data && walletState.data.availableBalance < 5000;

  return (
    <AppShell title="Dashboard">
      {loadError && !loading ? (
        <LoadError title="We could not load your dashboard" error={loadError} onRetry={retryLoad} />
      ) : loading ? (
        <div className="space-y-6" aria-busy="true" aria-label="Loading your dashboard">
          <div className="shimmer h-52 w-full rounded-3xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="shimmer h-32 rounded-[1.25rem]" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="shimmer h-72 rounded-[1.25rem] lg:col-span-2" />
            <div className="shimmer h-72 rounded-[1.25rem]" />
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* ── Hero ─────────────────────────────────────────────── */}
          <section className="hero-panel p-6 sm:p-8 lg:p-10" aria-labelledby="dashboard-welcome">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center">
              <div className="min-w-0">
                <p className="eyebrow">{timeGreeting()}</p>
                <h2
                  id="dashboard-welcome"
                  className="mt-3 break-words font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl"
                >
                  Welcome back, {greetingName} <span aria-hidden="true">👋</span>
                </h2>
                <p className="mt-3 max-w-lg text-sm text-white/75 sm:text-base">
                  {upcoming.length > 0
                    ? `You have ${upcoming.length} upcoming session${upcoming.length !== 1 ? 's' : ''}. Keep the momentum going.`
                    : 'Ready to learn? Find a tutor and book your next session.'}
                </p>

                <form onSubmit={submitSearch} className="mt-6 flex max-w-xl flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-white/60" aria-hidden="true" />
                    <input
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                      placeholder="Search a course unit, e.g. Mathematics"
                      aria-label="Search for a tutor by course unit"
                      className="h-12 w-full rounded-2xl border border-white/20 bg-night-950/45 pl-11 pr-3 text-sm text-white outline-none backdrop-blur transition placeholder:text-white/45 focus:border-volt-400/70 focus:ring-4 focus:ring-volt-400/15"
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn-sheen h-12 rounded-2xl bg-gradient-to-b from-volt-300 to-volt-400 px-6 text-sm font-bold text-night-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_12px_30px_-12px_rgba(212,255,36,0.8)] transition hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400"
                  >
                    Search
                  </button>
                </form>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    to="/tutors"
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" /> Find a tutor
                  </Link>
                  {walletState.data && (
                    <Link
                      to="/wallet"
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                    >
                      <Wallet className="h-4 w-4 text-volt-400" aria-hidden="true" />
                      <span className="num">{formatUGX(walletState.data.availableBalance)}</span>
                    </Link>
                  )}
                </div>
              </div>

              {/* Up next */}
              {nextSession ? (
                <div className="min-w-0 rounded-[1.25rem] border border-white/15 bg-night-950/45 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-md">
                  <div className="flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-volt-400">
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                      {isNextSoon ? (isToday(nextSession.scheduledAt) ? 'Today' : 'Tomorrow') : 'Up next'}
                    </p>
                    <span className="num rounded-full bg-volt-400/15 px-2.5 py-0.5 text-xs font-bold text-volt-300">
                      {timeUntil(nextSession.scheduledAt)}
                    </span>
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <SessionDateBlock value={nextSession.scheduledAt} />
                    <div className="min-w-0">
                      <p className="truncate font-display text-lg font-bold text-white">{nextSession.subject}</p>
                      <p className="mt-1 flex items-center gap-2 text-sm text-white/70">
                        <Avatar name={nextSession.tutor?.fullName ?? 'Tutor'} src={nextSession.tutor?.avatarUrl} size="sm" />
                        <span className="truncate">{nextSession.tutor?.fullName}</span>
                      </p>
                      <p className="num mt-1 text-xs text-white/60">
                        {formatTime(nextSession.scheduledAt)} · {formatDuration(nextSession.durationMinutes)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <a
                      href={sessionIcsHref(nextSession)}
                      download={sessionIcsFilename(nextSession)}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/15 text-sm font-semibold text-white transition hover:bg-white/10"
                    >
                      <CalendarPlus className="h-4 w-4" aria-hidden="true" /> Add
                    </a>
                    <Link
                      to={`/sessions/${nextSession.id}`}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-bold text-night-950 transition hover:bg-volt-300"
                    >
                      View <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="hidden min-w-0 rounded-[1.25rem] border border-white/15 bg-night-950/40 p-5 backdrop-blur-md lg:block">
                  <span className="icon-tile icon-tile-volt">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="mt-4 font-display text-lg font-bold text-white">Nothing booked yet</p>
                  <p className="mt-1 text-sm text-white/65">Pick a course unit and a tutor — your fee stays in escrow until the lesson happens.</p>
                </div>
              )}
            </div>
          </section>

          <GettingStarted sessions={sessions} wallet={walletState.data} userId={user?.id} />

          {/* ── Action prompts ───────────────────────────────────── */}
          {(pendingRequests.length > 0 || reviewable.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {pendingRequests.length > 0 && (
                <Link to="/sessions" className="glass glass-hover flex items-center gap-4 p-4">
                  <span className="icon-tile icon-tile-amber">
                    <Hourglass className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">
                      {pendingRequests.length} request{pendingRequests.length !== 1 ? 's' : ''} awaiting confirmation
                    </p>
                    <p className="text-xs text-white/55">A tutor will accept or decline shortly.</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-white/50" aria-hidden="true" />
                </Link>
              )}
              {reviewable.length > 0 && (
                <Link
                  to={`/sessions/${reviewable[0].id}/feedback`}
                  className="glass glass-hover ring-gradient flex items-center gap-4 p-4"
                >
                  <span className="icon-tile icon-tile-volt">
                    <Star className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">Rate your {reviewable[0].subject} session</p>
                    <p className="truncate text-xs text-white/55">How did it go with {reviewable[0].tutor?.fullName}?</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-volt-400" aria-hidden="true" />
                </Link>
              )}
            </div>
          )}

          {/* ── Stats ────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.label} className="glass min-w-0 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 text-[11px] font-semibold uppercase leading-tight tracking-wider text-white/55 sm:text-xs">{stat.label}</p>
                  <span className={`${TILE[stat.tint]} h-9 w-9 rounded-xl`}>
                    <stat.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="num mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{stat.value}</p>
                <p className="mt-1 truncate text-xs text-white/55">{stat.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid min-w-0 gap-8 lg:grid-cols-3">
            {/* ── Main column ─────────────────────────────────────── */}
            <div className="min-w-0 space-y-8 lg:col-span-2">
              <section>
                <SectionHeading
                  eyebrow="Schedule"
                  title="Upcoming sessions"
                  action={<SectionLink to="/sessions">View all</SectionLink>}
                />

                {upcoming.length === 0 ? (
                  <div className="glass flex flex-col items-center px-6 py-10 text-center sm:py-12">
                    <span className="icon-tile icon-tile-cobalt h-14 w-14 rounded-2xl">
                      <Calendar className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <p className="mt-4 font-display text-lg font-bold text-white">No upcoming sessions</p>
                    <p className="mt-1 text-sm text-white/55">Book a tutor to get started</p>
                    <Link
                      to="/tutors"
                      className="btn-sheen mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-6 text-sm font-bold text-night-950 transition hover:-translate-y-px"
                    >
                      Find a tutor <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {upcoming.slice(0, 3).map((session) => (
                      <Link
                        key={session.id}
                        to={`/sessions/${session.id}`}
                        className="glass glass-hover flex items-center gap-4 p-4 sm:p-5"
                      >
                        <SessionDateBlock value={session.scheduledAt} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <p className="truncate font-display text-base font-bold text-white sm:text-lg">{session.subject}</p>
                            <span className="hidden sm:inline"><SessionStatusBadge status={session.status} /></span>
                          </div>
                          <div className="mt-1.5 flex min-w-0 items-center gap-2 text-sm text-white/65">
                            <Avatar
                              name={session.tutor?.fullName ?? 'Tutor'}
                              src={session.tutor?.avatarUrl}
                              size="sm"
                            />
                            <span className="truncate">{session.tutor?.fullName}</span>
                            <span className="text-white/30" aria-hidden="true">·</span>
                            <span className="num shrink-0">{formatTime(session.scheduledAt)}</span>
                          </div>
                          <span className="mt-2 block sm:hidden"><SessionStatusBadge status={session.status} /></span>
                        </div>
                        <div className="hidden shrink-0 text-right sm:block">
                          <p className="num text-sm font-bold text-volt-400">{timeUntil(session.scheduledAt)}</p>
                          <p className="text-xs text-white/50">{formatDuration(session.durationMinutes)}</p>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-white/40" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              {(subjectStats.length > 0 || activity.length > 0) && (
                <div className="grid min-w-0 gap-8">
                  {subjectStats.length > 0 && (
                    <section className="min-w-0">
                      <SectionHeading eyebrow="Learning" title="Subject progress" />
                      <div className="glass space-y-5 p-5">
                        {subjectStats.map((item) => (
                          <div key={item.subject}>
                            <div className="mb-2 flex items-center justify-between gap-3">
                              <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-white">
                                <BookOpen className="h-4 w-4 shrink-0 text-cobalt-300" aria-hidden="true" />
                                <span className="truncate">{item.subject}</span>
                              </p>
                              <p className="num shrink-0 text-xs text-white/55">
                                {item.hours} hr{item.hours !== 1 ? 's' : ''} · {item.count} session{item.count !== 1 ? 's' : ''}
                              </p>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-cobalt-500 via-cobalt-400 to-volt-400 transition-all duration-300"
                                style={{ width: `${Math.max(8, (item.hours / maxSubjectHours) * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {activity.length > 0 && (
                    <section className="min-w-0">
                      <SectionHeading eyebrow="Timeline" title="Recent activity" />
                      <ol className="glass p-2">
                        {activity.map((item) => (
                          <li key={item.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-white/[0.03]">
                            <span className={`${TILE[item.tint]} h-8 w-8 rounded-lg`}>
                              <item.icon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <p className="min-w-0 flex-1 truncate text-sm text-white/75">{item.text}</p>
                            <p className="num shrink-0 text-xs text-white/50">{item.time}</p>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}
                </div>
              )}
            </div>

            {/* ── Right rail ──────────────────────────────────────── */}
            <aside className="min-w-0 space-y-6" aria-label="Shortcuts and progress">
              <section>
                <SectionHeading eyebrow="Shortcuts" title="Quick actions" />
                <div className="glass overflow-hidden p-2">
                  <Link
                    to="/tutors"
                    className="group flex items-center gap-3 rounded-2xl bg-gradient-to-br from-volt-300 to-volt-400 p-4 text-night-950 shadow-[0_12px_30px_-14px_rgba(212,255,36,0.7)] transition hover:-translate-y-px"
                  >
                    {upcoming.length === 0 ? (
                      <Sparkles className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{upcoming.length === 0 ? 'Book your first session' : 'Find another tutor'}</p>
                      <p className="text-xs text-night-950/65">{upcoming.length === 0 ? 'Find a tutor now' : 'Browse course units'}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                  <ul className="mt-1">
                    {[
                      { to: '/sessions', icon: Calendar, tint: 'cobalt' as Tint, label: 'My sessions', sub: `${sessions.length} total` },
                      {
                        to: '/wallet',
                        icon: Wallet,
                        tint: (lowBalance ? 'rose' : 'volt') as Tint,
                        label: 'My wallet',
                        sub: walletState.data ? `${formatUGX(walletState.data.availableBalance)} available` : 'Top up or withdraw',
                      },
                      { to: '/student/profile', icon: User, tint: 'violet' as Tint, label: 'My profile', sub: 'Update your details' },
                    ].map(({ to, icon: Icon, tint, label, sub }) => (
                      <li key={to}>
                        <Link to={to} className="group flex items-center gap-3 rounded-xl px-3 py-3 transition hover:bg-white/[0.05]">
                          <span className={`${TILE[tint]} h-9 w-9 rounded-xl`}>
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-white">{label}</p>
                            <p className={`num truncate text-xs ${tint === 'rose' ? 'text-rose-300' : 'text-white/55'}`}>{sub}</p>
                          </div>
                          <ArrowRight className="h-4 w-4 text-white/35 transition group-hover:translate-x-0.5 group-hover:text-white/70" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* Weekly goal */}
              <section className="glass p-5" aria-labelledby="weekly-goal-heading">
                <div className="flex items-center gap-5">
                  <div className="relative h-20 w-20 shrink-0">
                    <svg viewBox="0 0 72 72" className="h-20 w-20 -rotate-90" aria-hidden="true">
                      <circle cx="36" cy="36" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="7" />
                      <circle
                        cx="36"
                        cy="36"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--color-volt-400)"
                        strokeWidth="7"
                        strokeLinecap="round"
                        strokeDasharray={ringLength}
                        strokeDashoffset={ringLength * (1 - goalProgress)}
                        className="transition-[stroke-dashoffset] duration-300"
                      />
                    </svg>
                    <span className="num absolute inset-0 grid place-items-center font-display text-lg font-extrabold text-white">
                      {Math.round(goalProgress * 100)}%
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p id="weekly-goal-heading" className="text-sm font-bold text-white">Weekly goal</p>
                    <p className="num mt-0.5 text-xs text-white/55">{Math.min(weeklyHours, WEEKLY_GOAL_HOURS)}/{WEEKLY_GOAL_HOURS} hrs</p>
                    <p className="mt-2 text-xs text-white/60">
                      {weeklyHours >= WEEKLY_GOAL_HOURS
                        ? 'Goal reached this week!'
                        : `${WEEKLY_GOAL_HOURS - Math.min(weeklyHours, WEEKLY_GOAL_HOURS)} more hours to hit your goal`}
                    </p>
                    {streak > 0 && (
                      <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-amber-300/25 bg-amber-400/10 px-2 py-0.5 text-xs font-bold text-amber-200">
                        <Flame className="h-3 w-3" aria-hidden="true" /> {streak}-week streak
                      </span>
                    )}
                  </div>
                </div>
              </section>

              {/* Money */}
              <section className="glass-strong p-5" aria-labelledby="money-heading">
                <div className="flex items-center justify-between gap-2">
                  <p id="money-heading" className="text-xs font-semibold uppercase tracking-wider text-white/60">Invested in learning</p>
                  <TrendingUp className="h-4 w-4 text-volt-400" aria-hidden="true" />
                </div>
                <p className="num mt-2 font-display text-2xl font-extrabold text-white">{formatUGX(totalInvested)}</p>
                <p className="num mt-0.5 text-xs text-white/55">
                  Across {booked.length} booked session{booked.length !== 1 ? 's' : ''} · avg {formatUGX(avgFee)}
                </p>
                <div className="divider-glow my-4" />
                <div className="flex items-start gap-3">
                  <span className="icon-tile icon-tile-emerald h-9 w-9 rounded-xl">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-white">
                      Payments secured
                      <span className="num text-xs font-bold text-volt-400">{formatUGX(walletState.data?.escrowBalance ?? 0)} in escrow</span>
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-white/55">
                      Pay with MTN MoMo or Airtel Money. Your fee is held in escrow by TutorUG and only released to the tutor after the session is completed and confirmed.
                    </p>
                  </div>
                </div>
              </section>

              {/* Recommended tutors */}
              {recommended.length > 0 && (
                <section>
                  <SectionHeading
                    eyebrow="For you"
                    title="Recommended for you"
                    action={<SectionLink to="/tutors">Browse</SectionLink>}
                  />
                  <div className="space-y-2">
                    {recommended.map((tutor) => (
                      <Link key={tutor.id} to={`/tutors/${tutor.id}`} className="glass glass-hover flex items-center gap-3 p-3">
                        <Avatar name={tutor.fullName} src={tutor.avatarUrl} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-white">{tutor.fullName}</p>
                          <div className="mt-1 flex gap-1 overflow-hidden">
                            {tutor.subjects.slice(0, 2).map((subject) => (
                              <span key={subject} className="tag max-w-[7rem] shrink-0 truncate">{subject}</span>
                            ))}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="flex items-center justify-end gap-1 text-xs font-bold text-white">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" /> {formatRating(tutor.rating)}
                          </p>
                          <p className="num mt-0.5 text-xs text-white/55">{formatUGX(tutor.hourlyRate)}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </aside>
          </div>
        </div>
      )}
    </AppShell>
  );
}
