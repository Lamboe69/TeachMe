import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownUp, Calendar, CalendarCheck, CalendarDays, CalendarPlus, ChevronRight, Clock, Plus, Search, SearchX, Zap } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { LoadError } from '@/components/ui/LoadError';
import { useAuth } from '@/context/AuthContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { sessionIcsFilename, sessionIcsHref } from '@/utils/calendar';
import { formatRelative } from '@/utils/format';
import { isUpcoming, SESSION_STATUS_META } from '@/utils/sessionPermissions';
import { Avatar } from '@/components/ui/Avatar';
import { PageHeader } from '@/components/ui/PageHeader';
import { SessionDateBlock } from '@/components/session/SessionCard';
import { SessionStatusBadge } from '@/components/session/SessionStatusBadge';
import type { Session, SessionStatus } from '@/types';

const TABS = [
  { id: 'ALL', label: 'All' },
  { id: 'REQUESTED', label: 'Requested' },
  { id: 'ACCEPTED', label: 'Accepted' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'DISPUTED', label: 'Under review' },
];

const SORTS = [
  { value: 'upcoming', label: 'Upcoming first' },
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

/** Left accent bar per status tone (colour is backed up by the icon + label badge). */
const ACCENT: Record<string, string> = {
  accepted: 'bg-cobalt-400',
  pending: 'bg-amber-300',
  completed: 'bg-emerald-300',
  cancelled: 'bg-rose-300',
  neutral: 'bg-white/20',
};

const HINT_STYLE: Record<'volt' | 'cobalt', string> = {
  volt: 'border-volt-400/35 bg-volt-400/10 text-volt-300',
  cobalt: 'border-cobalt-400/35 bg-cobalt-500/15 text-cobalt-200',
};

function timeOf(session: Session): number {
  return new Date(session.scheduledAt).getTime();
}

function counterpartOf(session: Session, userId: string | undefined) {
  return session.student.id === userId ? session.tutor : session.student;
}

/** The one thing the user should do next with this session, if anything. */
function nextAction(session: Session, isTutor: boolean): { label: string; tone: 'volt' | 'cobalt' } | null {
  if (session.status === 'REQUESTED') {
    return isTutor ? { label: 'Needs your response', tone: 'volt' } : { label: 'Awaiting tutor', tone: 'cobalt' };
  }
  if (session.status === 'ACCEPTED') {
    if (!isPast(session)) return { label: formatRelative(session.scheduledAt), tone: 'cobalt' };
    const confirmed = isTutor ? session.tutorConfirmedAt : session.studentConfirmedAt;
    return confirmed ? null : { label: 'Confirm it happened', tone: 'volt' };
  }
  if (session.status === 'COMPLETED' && !isTutor && !session.hasReview) {
    return { label: 'Leave a review', tone: 'volt' };
  }
  return null;
}

function isPast(session: Session): boolean {
  const time = timeOf(session);
  return Number.isFinite(time) ? time < Date.now() : false;
}

function sortSessions(sessions: Session[], key: string): Session[] {
  const copy = [...sessions];
  if (key === 'newest') return copy.sort((a, b) => timeOf(b) - timeOf(a));
  if (key === 'oldest') return copy.sort((a, b) => timeOf(a) - timeOf(b));
  const now = Date.now();
  const upcoming = copy.filter((s) => timeOf(s) >= now).sort((a, b) => timeOf(a) - timeOf(b));
  const past = copy.filter((s) => timeOf(s) < now).sort((a, b) => timeOf(b) - timeOf(a));
  return [...upcoming, ...past];
}

function matchesSearch(session: Session, query: string, userId: string | undefined): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const counterpart = counterpartOf(session, userId);
  return `${counterpart?.fullName ?? ''} ${session.subject}`.toLowerCase().includes(needle);
}

export function SessionsPageNew() {
  const { user } = useAuth();
  const isTutor = user?.role === 'TUTOR';
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [sortKey, setSortKey] = useState('upcoming');
  const sessionsState = useAsyncData(() => services.sessions.listMine(), []);
  const sessions = useMemo<Session[]>(() => sessionsState.data ?? [], [sessionsState.data]);

  const tabs = useMemo(() => TABS.map((tab) => ({
    ...tab,
    count: tab.id === 'ALL' ? sessions.length : sessions.filter((s) => s.status === (tab.id as SessionStatus)).length,
  })), [sessions]);

  const visible = useMemo(() => {
    const byTab = activeTab === 'ALL' ? sessions : sessions.filter((s) => s.status === activeTab);
    const searched = byTab.filter((s) => matchesSearch(s, searchInput, user?.id));
    return sortSessions(searched, sortKey);
  }, [sessions, activeTab, searchInput, sortKey, user?.id]);

  const searching = searchInput.trim() !== '';

  const upcomingCount = sessions.filter(isUpcoming).length;
  const needsAction = sessions.filter((s) => nextAction(s, isTutor)?.tone === 'volt').length;

  return (
    <AppShell title="Sessions">
      <div className="space-y-6">
        <PageHeader
          variant="hero"
          icon={CalendarDays}
          eyebrow="Your sessions"
          title="My sessions"
          description={
            <>
              <span>Track and manage all your tutoring sessions in one place</span>
              {sessionsState.data ? (
                <span className="mt-4 flex flex-wrap gap-2">
                  <span className="num inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                    <CalendarCheck className="h-3.5 w-3.5 text-cobalt-200" aria-hidden="true" /> {upcomingCount} upcoming
                  </span>
                  {needsAction > 0 ? (
                    <span className="num inline-flex items-center gap-1.5 rounded-full border border-volt-400/40 bg-volt-400/15 px-3 py-1 text-xs font-semibold text-volt-300">
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" /> {needsAction} need{needsAction === 1 ? 's' : ''} your action
                    </span>
                  ) : null}
                </span>
              ) : null}
            </>
          }
          actions={
            <Link
              to="/tutors"
              className="btn-sheen inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-5 text-sm font-bold text-night-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_12px_30px_-12px_rgba(212,255,36,0.8)] transition hover:-translate-y-px"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Book a session
            </Link>
          }
        />

        {/* Toolbar: search, sort, status chips */}
        <div className="glass space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-white/50" aria-hidden="true" />
              <input
                type="search"
                placeholder="Search by tutor name or course unit…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search your sessions"
                className="field-dark h-12 pl-11"
              />
            </div>
            <div className="relative sm:w-56">
              <ArrowDownUp className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-white/50" aria-hidden="true" />
              <select
                aria-label="Sort sessions by"
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value)}
                className="field-dark h-12 pl-11 font-semibold [color-scheme:dark]"
              >
                {SORTS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Filter sessions by status"
            className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`chip min-h-10 shrink-0 whitespace-nowrap ${selected ? 'chip-active' : ''}`}
                >
                  {tab.label}
                  <span
                    className={`num rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                      selected ? 'bg-night-950/15 text-night-950' : 'bg-white/10 text-white/60'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {sessionsState.error && !sessionsState.loading && (
          <LoadError title="We could not load your sessions" error={sessionsState.error} onRetry={sessionsState.reload} />
        )}

        {sessionsState.loading && !sessionsState.data && (
          <div className="space-y-3" aria-busy="true" aria-label="Loading sessions">
            {Array.from({ length: 3 }).map((_, i) => <div key={i} className="shimmer h-24 w-full rounded-[1.25rem]" />)}
          </div>
        )}

        {sessionsState.data && (
          <div>
            <p aria-live="polite" className="mb-3 text-sm font-semibold text-white/55">
              <span className="num">{visible.length}</span> session{visible.length !== 1 ? 's' : ''}
              {activeTab !== 'ALL' ? ` · ${TABS.find((t) => t.id === activeTab)?.label.toLowerCase()}` : ''}
            </p>

            {visible.length === 0 ? (
              <div className="glass flex flex-col items-center px-6 py-14 text-center">
                <span className={`icon-tile h-16 w-16 rounded-2xl ${searching ? 'icon-tile-violet' : 'icon-tile-cobalt'}`}>
                  {searching ? <SearchX className="h-7 w-7" aria-hidden="true" /> : <Calendar className="h-7 w-7" aria-hidden="true" />}
                </span>
                {sessions.length === 0 ? (
                  <>
                    <h3 className="mt-5 font-display text-xl font-bold text-white">No sessions yet</h3>
                    <p className="mt-2 max-w-sm text-sm text-white/60">Browse the tutor directory and request your first session</p>
                    <Link
                      to="/tutors"
                      className="btn-sheen mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-6 text-sm font-bold text-night-950 transition hover:-translate-y-px"
                    >
                      Find a tutor <Plus className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </>
                ) : (
                  <>
                    <h3 className="mt-5 font-display text-xl font-bold text-white">
                      {searching ? 'No sessions match your search' : `No ${activeTab.toLowerCase()} sessions`}
                    </h3>
                    <p className="mt-2 max-w-sm text-sm text-white/60">
                      {searching ? 'Try a different name or course unit.' : 'Nothing here right now — check another tab.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => { setSearchInput(''); setActiveTab('ALL'); }}
                      className="mt-6 inline-flex h-11 items-center rounded-xl border border-white/15 bg-white/[0.04] px-6 text-sm font-semibold text-white transition hover:border-cobalt-400/60 hover:bg-cobalt-500/20"
                    >
                      Show all sessions
                    </button>
                  </>
                )}
              </div>
            ) : (
              <ul className="space-y-3">
                {visible.map((session) => {
                  const meta = SESSION_STATUS_META[session.status] ?? SESSION_STATUS_META.UNKNOWN;
                  const counterpart = counterpartOf(session, user?.id);
                  const name = counterpart?.fullName ?? 'User';
                  const hint = nextAction(session, isTutor);
                  const canAddToCalendar = session.status === 'ACCEPTED' && isUpcoming(session);
                  const past = isPast(session);
                  return (
                    <li
                      key={session.id}
                      className="glass glass-hover relative flex items-center gap-4 overflow-hidden p-4 pl-5 sm:p-5 sm:pl-6"
                    >
                      <span className={`absolute inset-y-0 left-0 w-1 ${ACCENT[meta.tone] ?? ACCENT.neutral}`} aria-hidden="true" />
                      <Link
                        to={`/sessions/${session.id}`}
                        className="absolute inset-0 z-0 rounded-[1.25rem] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-volt-400"
                        aria-label={`View ${session.subject} session with ${name}`}
                      />

                      <SessionDateBlock value={session.scheduledAt} tone={past ? 'muted' : 'cobalt'} />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <h4 className="truncate font-display text-base font-bold text-white sm:text-lg">{session.subject}</h4>
                          <SessionStatusBadge status={session.status} />
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-white/65">
                          <span className="flex min-w-0 items-center gap-2">
                            <Avatar name={name} src={counterpart?.avatarUrl} size="sm" />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-white">{name}</span>
                              <span className="block text-xs text-white/50">{session.student.id === user?.id ? 'Tutor' : 'Student'}</span>
                            </span>
                          </span>
                          <span className="num flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-cobalt-300" aria-hidden="true" />
                            {new Date(session.scheduledAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                            {' · '}
                            {new Date(session.scheduledAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        {hint && (
                          <span className={`mt-2 inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold sm:hidden ${HINT_STYLE[hint.tone]}`}>
                            {hint.label}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
                        {hint && (
                          <span className={`hidden rounded-full border px-3 py-1 text-xs font-bold sm:inline-flex ${HINT_STYLE[hint.tone]}`}>
                            {hint.label}
                          </span>
                        )}
                        {canAddToCalendar && (
                          <a
                            href={sessionIcsHref(session)}
                            download={sessionIcsFilename(session)}
                            className="relative z-10 grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-white/60 transition hover:border-cobalt-400/60 hover:text-white"
                            aria-label={`Add ${session.subject} session to calendar`}
                            title="Add to calendar"
                          >
                            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                          </a>
                        )}
                        <ChevronRight className="hidden h-5 w-5 text-white/35 sm:block" aria-hidden="true" />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
