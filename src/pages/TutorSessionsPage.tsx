import { useMemo, useState } from 'react';
import { ArrowLeft, CalendarCheck2, CalendarDays, CalendarX2, CheckCircle2, Clock, Inbox } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { AppShell } from '@/components/layout/AppShell';
import { Button, ButtonLink } from '@/components/ui/Button';
import { TabPanel, Tabs } from '@/components/ui/Tabs';
import { SessionActions } from '@/components/session/SessionActions';
import { SessionCard } from '@/components/session/SessionCard';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import type { Session, SessionStatus } from '@/types';

const TAB_ORDER: Array<{ value: string; label: string; statuses: SessionStatus[] }> = [
  { value: 'ALL', label: 'All', statuses: [] },
  { value: 'REQUESTED', label: 'Requests', statuses: ['REQUESTED'] },
  { value: 'ACCEPTED', label: 'Confirmed', statuses: ['ACCEPTED'] },
  { value: 'COMPLETED', label: 'Completed', statuses: ['COMPLETED'] },
  { value: 'CANCELLED', label: 'Cancelled', statuses: ['CANCELLED'] },
  { value: 'REJECTED', label: 'Declined', statuses: ['REJECTED'] },
  { value: 'DISPUTED', label: 'Under review', statuses: ['DISPUTED'] },
];

export function TutorSessionsPage() {
  const { data, error, loading, reload, setData } = useAsyncData(
    () => services.sessions.listMine(),
    [],
  );
  const [tab, setTab] = useState('REQUESTED');

  const sessions = useMemo(() => data ?? [], [data]);

  const tabs = useMemo(
    () =>
      TAB_ORDER.map((entry) => ({
        value: entry.value,
        label: entry.label,
        count:
          entry.statuses.length === 0
            ? sessions.length
            : sessions.filter((session) => entry.statuses.includes(session.status)).length,
      })),
    [sessions],
  );

  const visible = useMemo(() => {
    const entry = TAB_ORDER.find((item) => item.value === tab);
    if (!entry || entry.statuses.length === 0) return sessions;
    return sessions.filter((session) => entry.statuses.includes(session.status));
  }, [sessions, tab]);

  const handleUpdated = (updated: Session) => {
    setData((current) =>
      (current ?? []).map((session) => (session.id === updated.id ? updated : session)),
    );
  };

  const countOf = (value: string) => tabs.find((item) => item.value === value)?.count ?? 0;
  const summary = [
    { label: 'Requests', value: countOf('REQUESTED'), icon: Inbox, tint: 'amber' },
    { label: 'Confirmed', value: countOf('ACCEPTED'), icon: CalendarCheck2, tint: 'cobalt' },
    { label: 'Completed', value: countOf('COMPLETED'), icon: CheckCircle2, tint: 'emerald' },
  ];

  return (
    <AppShell title="Session requests">
      <div className="space-y-8">
        <section className="hero-panel p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <span className="hidden h-14 w-14 shrink-0 place-items-center rounded-2xl border border-white/20 bg-white/10 text-volt-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] sm:grid">
                <CalendarDays className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="eyebrow">Tutor sessions</p>
                <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Manage your sessions</h1>
                <p className="mt-2 max-w-2xl text-sm text-white/75 sm:text-base">
                  Accept or decline booking requests, mark lessons as completed and keep your teaching calendar up to date.
                </p>
              </div>
            </div>
            <ButtonLink
              to="/tutor/dashboard"
              variant="outline"
              leftIcon={ArrowLeft}
              className="shrink-0 self-start border-white/30 bg-white/10 text-white hover:border-white/50 hover:bg-white/15 lg:self-end"
            >
              Back to dashboard
            </ButtonLink>
          </div>

          <dl className="mt-7 grid grid-cols-3 gap-3 sm:max-w-xl">
            {summary.map(({ label, value, icon: Icon, tint }) => (
              <div key={label} className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/15 bg-night-950/30 p-3 backdrop-blur">
                <span className={`icon-tile icon-tile-${tint} hidden h-9 w-9 rounded-xl sm:grid`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <dt className="truncate text-xs font-medium text-white/70">{label}</dt>
                  <dd className="num font-display text-xl font-bold text-white">{loading ? '—' : value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>

        <div>
        <div className="space-y-3">
          <Tabs items={tabs} value={tab} onChange={setTab} ariaLabel="Filter sessions by status" />
          {!loading && tab === 'REQUESTED' && visible.length > 0 ? (
            <p className="flex items-center gap-2 text-sm text-amber-200/90">
              <Clock className="h-4 w-4" aria-hidden="true" />
              {visible.length} request{visible.length !== 1 ? 's' : ''} waiting for your answer — students are notified as soon as you respond.
            </p>
          ) : null}
        </div>

        <div className="mt-2">
          {error ? (
            <Alert
              tone="error"
              title="We could not load your sessions"
              action={
                <Button variant="outline" size="sm" onClick={reload}>
                  Try again
                </Button>
              }
            >
              {error.message}
            </Alert>
          ) : null}

          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="glass flex items-start gap-4 p-5">
                  <div className="shimmer h-12 w-12 rounded-full" />
                  <div className="flex-1 space-y-3">
                    <div className="shimmer h-4 w-1/3 rounded" />
                    <div className="shimmer h-3 w-1/2 rounded" />
                    <div className="shimmer h-9 w-48 rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {!loading && !error ? (
            <TabPanel id="tutor-sessions-panel" active>
              {visible.length === 0 ? (
                <div className="glass flex flex-col items-center px-6 py-14 text-center">
                  <span className={`icon-tile h-14 w-14 rounded-2xl ${tab === 'REQUESTED' ? 'icon-tile-emerald' : 'icon-tile-cobalt'}`}>
                    {tab === 'REQUESTED' ? <Inbox className="h-6 w-6" aria-hidden="true" /> : <CalendarX2 className="h-6 w-6" aria-hidden="true" />}
                  </span>
                  <p className="mt-4 font-display text-lg font-bold text-white">
                    {tab === 'REQUESTED'
                      ? 'No booking requests waiting'
                      : tab === 'ALL'
                        ? 'No sessions yet'
                        : `No ${tab.toLowerCase()} sessions`}
                  </p>
                  <p className="mt-1 max-w-md text-sm text-white/60">
                    {tab === 'REQUESTED'
                      ? 'New requests from students appear here. Accept one to confirm the lesson.'
                      : tab === 'ALL'
                        ? 'Sessions will appear here once students start booking lessons with you.'
                        : 'Try another tab to see your other sessions.'}
                  </p>
                  {tab !== 'ALL' ? (
                    <Button variant="outline" className="mt-5" onClick={() => setTab('ALL')}>
                      Show all sessions
                    </Button>
                  ) : null}
                </div>
              ) : (
                <ul className="space-y-4">
                  {visible.map((session) => (
                    <li key={session.id} className="animate-rise">
                      <SessionCard
                        session={session}
                        perspective="tutor"
                        actions={
                          <SessionActions session={session} onUpdated={handleUpdated} compact />
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
            </TabPanel>
          ) : null}
        </div>
        </div>
      </div>
    </AppShell>
  );
}
