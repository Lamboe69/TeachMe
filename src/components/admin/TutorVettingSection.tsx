import { useMemo, useState, type ReactNode } from 'react';
import {
  BadgeCheck,
  Ban,
  BookOpen,
  Briefcase,
  CalendarDays,
  MapPin,
  MessageSquareWarning,
  PanelRightOpen,
  SearchX,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  UserX,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { services } from '@/services';
import { cn } from '@/utils/cn';
import { toAppError } from '@/utils/apiError';
import { formatDate, formatRate, formatRating, formatRelative, formatUGX } from '@/utils/format';
import type { AppError } from '@/utils/apiError';
import type { AdminUser } from '@/services/admin.types';
import { AdminButton, AdminError, useAdminToast } from './ui';
import { UserDrawer } from './UserDrawer';
import {
  IncompleteWarning,
  RequestChangesModal,
  VettingChecklist,
  VettingNoteCallout,
  VettingStatus,
} from './TutorVetting';
import { tutorVetting, type TutorVetting } from './vetting';
import {
  EmptyState,
  ExportButton,
  Kpi,
  KpiGrid,
  OpsPanel,
  OpsPanelHeader,
  OpsSkeleton,
  Pagination,
  PersonCell,
  ROW,
  ReasonModal,
  SearchField,
  SortHeader,
  SuspendedBadge,
  TD,
  TH,
  TableScroller,
} from './OpsKit';
import { downloadCsv } from './csv';
import { matchesSearch, onRowKey, plural, sortRows, useDrawerParam, usePagination, useSort } from './OpsLib';

type SortKey = 'name' | 'rating' | 'sessions' | 'rate' | 'joined';
type Busy = { id: string; kind: 'verify' | 'unverify' | 'feature' } | null;

/** Verification queue for new tutors, plus featuring / un-verifying the rest. */
export function TutorVettingSection({
  users,
  loading,
  error,
  onRetry,
  onChanged,
}: {
  users: AdminUser[] | null;
  loading: boolean;
  error: AppError | null;
  onRetry: () => void;
  onChanged: () => void;
}) {
  const { toast } = useAdminToast();
  const drawer = useDrawerParam('user');
  const [busy, setBusy] = useState<Busy>(null);
  const [suspending, setSuspending] = useState<AdminUser | null>(null);
  const [requesting, setRequesting] = useState<AdminUser | null>(null);
  const [search, setSearch] = useState('');
  const { sort, toggle } = useSort<SortKey>({ key: 'sessions', dir: 'desc' });

  const tutors = useMemo(() => (users ?? []).filter((u) => u.role === 'TUTOR'), [users]);
  const queue = useMemo(() => {
    const rank = (u: AdminUser, v: TutorVetting) => (u.vettingNote ? 2 : v.complete ? 0 : 1);
    return tutors
      .filter((u) => !u.verified && !u.suspended)
      .map((u) => ({ user: u, vetting: tutorVetting(u) }))
      .sort((a, b) => rank(a.user, a.vetting) - rank(b.user, b.vetting) || (a.user.createdAt ?? '').localeCompare(b.user.createdAt ?? ''));
  }, [tutors]);
  const newUnits = useMemo(
    () => tutors.filter((u) => !u.suspended).map((u) => ({ user: u, units: tutorVetting(u).unitsToApprove })).filter((x) => x.units.length),
    [tutors],
  );
  const verified = useMemo(() => {
    const rows = tutors.filter((u) => u.verified && matchesSearch(search, u.fullName, u.email, ...(u.tutor?.subjects ?? [])));
    return sortRows(rows, sort, (u, key) => {
      switch (key) {
        case 'name': return u.fullName.toLowerCase();
        case 'rating': return u.tutor?.rating ?? null;
        case 'rate': return u.tutor?.hourlyRate ?? null;
        case 'joined': return u.createdAt;
        default: return u.sessionCount;
      }
    });
  }, [tutors, search, sort]);
  const pager = usePagination(verified);

  if (error && !users) return <AdminError error={error} onRetry={onRetry} title="Could not load tutors" />;
  if (loading && !users) return <OpsSkeleton kpis={4} />;

  const run = async (u: AdminUser, kind: 'verify' | 'unverify' | 'feature', action: () => Promise<unknown>, message: string) => {
    setBusy({ id: u.id, kind });
    try {
      await action();
      toast(message, 'success');
      onChanged();
    } catch (err) {
      toast(toAppError(err).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  const verify = (u: AdminUser, value: boolean) =>
    run(u, value ? 'verify' : 'unverify', () => services.admin.setTutorVerified(u.id, value),
      value ? `${u.fullName} is now verified.` : `${u.fullName} is no longer verified.`);
  const feature = (u: AdminUser) =>
    run(u, 'feature', () => services.admin.setTutorFeatured(u.id, !u.featured),
      u.featured ? `${u.fullName} is no longer featured.` : `${u.fullName} is now featured in search.`);
  const isBusy = (u: AdminUser, kind: NonNullable<Busy>['kind']) => busy?.id === u.id && busy.kind === kind;

  const featuredCount = tutors.filter((u) => u.featured).length;
  const verifiedCount = tutors.filter((u) => u.verified).length;
  const suspendedCount = tutors.filter((u) => u.suspended).length;
  const readyCount = queue.filter((q) => q.vetting.complete && !q.user.vettingNote).length;
  const waitingCount = queue.length - readyCount;
  const incompleteVerified = tutors.filter((u) => u.verified && !tutorVetting(u).complete).length;

  const exportCsv = () =>
    downloadCsv(
      `tutorug-verified-tutors-${new Date().toISOString().slice(0, 10)}.csv`,
      verified.map((u) => ({
        ID: u.id,
        Name: u.fullName,
        Email: u.email,
        Subjects: u.tutor?.subjects.join('; '),
        'Hourly rate (UGX)': u.tutor?.hourlyRate,
        Rating: u.tutor?.rating,
        Reviews: u.tutor?.reviewCount,
        Sessions: u.sessionCount,
        Featured: u.featured ? 'Yes' : 'No',
        Suspended: u.suspended ? 'Yes' : 'No',
        Joined: u.createdAt,
      })),
    );

  return (
    <div className="space-y-5">
      <KpiGrid cols={4}>
        <Kpi label="Ready to verify" value={readyCount.toLocaleString('en-US')} hint={readyCount ? 'Complete profiles' : 'Nobody waiting on you'} icon={UserCheck} tone="green" />
        <Kpi label="Waiting on the tutor" value={waitingCount.toLocaleString('en-US')} hint="Incomplete profiles" icon={MessageSquareWarning} tone="amber" />
        <Kpi label="Verified tutors" value={verifiedCount.toLocaleString('en-US')} hint={`of ${plural(tutors.length, 'tutor')}${incompleteVerified ? ` · ${incompleteVerified} need attention` : ''}`} icon={BadgeCheck} tone="blue" />
        <Kpi label="Featured" value={featuredCount.toLocaleString('en-US')} hint={suspendedCount ? `${plural(suspendedCount, 'tutor')} suspended` : 'Listed first in search'} icon={Sparkles} tone="violet" />
      </KpiGrid>

      <OpsPanel>
        <OpsPanelHeader
          title="Verification queue"
          hint={queue.length ? `${plural(queue.length, 'applicant')} · ready profiles first, then oldest sign-ups` : 'Every new tutor is reviewed here before earning the verified badge.'}
        />
        {queue.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-8 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-emerald-50 to-blue-50 text-emerald-600 ring-1 ring-emerald-100">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 font-semibold tracking-tight text-slate-900">No applicants waiting</p>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              New tutor sign-ups land here. You can verify a tutor once their profile has a bio, subjects, an hourly rate and weekly availability, and they have passed an assessment.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200/70">
            {queue.map(({ user: u, vetting }) => (
              <li key={u.id} className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
                <div className="min-w-0">
                  <div className="flex items-start gap-3">
                    <Avatar name={u.fullName} src={u.avatarUrl} size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="truncate font-semibold tracking-tight text-slate-900">{u.fullName}</h4>
                        <VettingStatus user={u} vetting={vetting} />
                      </div>
                      <p className="truncate text-xs text-slate-500">{u.email} · joined {formatRelative(u.createdAt) || formatDate(u.createdAt)}</p>
                    </div>
                    <p className="shrink-0 text-right text-sm font-semibold tabular-nums text-slate-900">
                      {u.tutor?.hourlyRate ? formatUGX(u.tutor.hourlyRate) : <span className="font-normal text-slate-400">No rate</span>}
                      <span className="block text-[11px] font-normal text-slate-500">per hour</span>
                    </p>
                  </div>

                  {u.tutor?.subjects.length ? (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {u.tutor.subjects.slice(0, 6).map((s) => (
                        <span key={s} className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-[#1e40af]">{s}</span>
                      ))}
                      {u.tutor.subjects.length > 6 ? <span className="px-1 text-xs text-slate-500">+{u.tutor.subjects.length - 6}</span> : null}
                    </div>
                  ) : null}

                  <p className={cn('mt-3 line-clamp-3 text-sm leading-relaxed', u.bio?.trim() ? 'text-slate-600' : 'italic text-slate-400')}>
                    {u.bio?.trim() || 'No bio written yet.'}
                  </p>

                  <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600">
                    <Fact icon={MapPin}>{u.tutor?.location ?? <span className="text-slate-400">No location</span>}</Fact>
                    <Fact icon={Briefcase}>{u.tutor?.yearsExperience != null ? `${u.tutor.yearsExperience} yrs experience` : <span className="text-slate-400">Experience not set</span>}</Fact>
                    <Fact icon={CalendarDays}>{u.tutor?.availableDays ? `Available ${u.tutor.availableDays} day${u.tutor.availableDays === 1 ? '' : 's'} a week` : <span className="text-slate-400">No availability</span>}</Fact>
                  </dl>
                </div>

                <div className="flex min-w-0 flex-col gap-3 rounded-xl bg-slate-50/80 p-3 ring-1 ring-slate-200/70">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Verification checklist</p>
                  <VettingChecklist vetting={vetting} columns={1} />
                  <VettingNoteCallout user={u} />
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                    <span title={vetting.blockedReason ?? undefined} className="inline-flex">
                      <AdminButton
                        variant="primary"
                        icon={BadgeCheck}
                        loading={isBusy(u, 'verify')}
                        disabled={!!busy || !vetting.complete}
                        aria-describedby={vetting.complete ? undefined : `verify-blocked-${u.id}`}
                        onClick={() => verify(u, true)}
                      >
                        Verify
                      </AdminButton>
                    </span>
                    <AdminButton icon={MessageSquareWarning} disabled={!!busy} onClick={() => setRequesting(u)}>
                      Request changes
                    </AdminButton>
                  </div>
                  {!vetting.complete ? (
                    <p id={`verify-blocked-${u.id}`} className="-mt-1 text-xs text-slate-500">
                      Verify unlocks once all {vetting.checks.length} items are ticked.
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-slate-200/70 pt-2 text-sm">
                    <button type="button" onClick={() => drawer.open(u.id)} className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900">
                      <PanelRightOpen className="h-4 w-4" aria-hidden="true" />Notes & quiz answers
                    </button>
                    <button type="button" disabled={!!busy} onClick={() => setSuspending(u)} className="inline-flex items-center gap-1.5 font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50">
                      <Ban className="h-4 w-4" aria-hidden="true" />Suspend
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </OpsPanel>

      {newUnits.length ? (
        <OpsPanel>
          <OpsPanelHeader title="New units to approve" hint="Verified tutors who passed another quiz. Students cannot book these units yet." />
          <ul className="divide-y divide-slate-200/70">
            {newUnits.map(({ user: u, units }) => (
              <li key={u.id} className="flex flex-wrap items-center gap-3 p-4">
                <Avatar name={u.fullName} src={u.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-semibold text-slate-900">{u.fullName}</p>
                  <p className="text-sm text-slate-600">{units.map((unit) => `${unit.unit} (${unit.score}%)`).join(', ')}</p>
                </div>
                <AdminButton icon={PanelRightOpen} onClick={() => drawer.open(u.id)}>Review</AdminButton>
              </li>
            ))}
          </ul>
        </OpsPanel>
      ) : null}

      <OpsPanel>
        <OpsPanelHeader title="Verified tutors" hint="Featured tutors are listed first in search. Click a row for the full profile." />
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/70 p-4">
          <SearchField value={search} onChange={(v) => { setSearch(v); pager.setPage(1); }} placeholder="Search name, email or subject" label="Search verified tutors" />
          <ExportButton onClick={exportCsv} disabled={verified.length === 0} />
        </div>
        {verified.length === 0 ? (
          <EmptyState icon={verifiedCount === 0 ? BookOpen : SearchX} title={verifiedCount === 0 ? 'No verified tutors yet' : 'No tutors match'}>
            {verifiedCount === 0 ? 'Verify tutors from the queue above.' : 'Try a different search.'}
          </EmptyState>
        ) : (
          <TableScroller minWidth={920}>
            <thead>
              <tr>
                <SortHeader label="Tutor" column="name" sort={sort} onSort={toggle} />
                <th className={TH}>Subjects</th>
                <SortHeader label="Rate / hr" column="rate" sort={sort} onSort={toggle} align="right" />
                <SortHeader label="Rating" column="rating" sort={sort} onSort={toggle} align="right" />
                <SortHeader label="Sessions" column="sessions" sort={sort} onSort={toggle} align="right" />
                <th className={`${TH} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pager.pageRows.map((u) => (
                <tr key={u.id} tabIndex={0} className={ROW} onClick={() => drawer.open(u.id)} onKeyDown={onRowKey(() => drawer.open(u.id))}>
                  <td className={TD}>
                    <PersonCell
                      name={u.fullName}
                      email={u.email}
                      src={u.avatarUrl}
                      meta={<BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[#2563eb]" aria-label="Verified" />}
                    />
                    {u.suspended || !tutorVetting(u).complete ? (
                      <div className="mt-1 flex flex-wrap gap-1 pl-12">
                        {u.suspended ? <SuspendedBadge /> : null}
                        <IncompleteWarning vetting={tutorVetting(u)} />
                      </div>
                    ) : null}
                  </td>
                  <td className={TD}>
                    <span className="block max-w-[16rem] truncate text-slate-600">{u.tutor?.subjects.join(', ') || '—'}</span>
                  </td>
                  <td className={`${TD} whitespace-nowrap text-right tabular-nums`}>{u.tutor?.hourlyRate ? formatRate(u.tutor.hourlyRate).replace(' / hr', '') : <span className="text-slate-400">Not set</span>}</td>
                  <td className={`${TD} whitespace-nowrap text-right tabular-nums`}>
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                      {formatRating(u.tutor?.rating)}
                      <span className="text-xs text-slate-400">({u.tutor?.reviewCount ?? 0})</span>
                    </span>
                  </td>
                  <td className={`${TD} text-right tabular-nums ${u.sessionCount === 0 ? 'text-slate-400' : ''}`}>{u.sessionCount}</td>
                  <td className={`${TD} text-right`}>
                    <div className="inline-flex items-center gap-2" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <FeatureToggle on={u.featured} loading={isBusy(u, 'feature')} disabled={!!busy || !u.verified || u.suspended} reason={u.suspended ? 'Suspended tutors cannot be featured.' : !u.verified ? 'Only verified tutors can be featured.' : undefined} onToggle={() => feature(u)} name={u.fullName} />
                      {!tutorVetting(u).complete ? (
                        <AdminButton variant="ghost" icon={MessageSquareWarning} disabled={!!busy} onClick={() => setRequesting(u)}>
                          Request changes
                        </AdminButton>
                      ) : null}
                      <AdminButton variant="ghost" icon={UserX} loading={isBusy(u, 'unverify')} disabled={!!busy} onClick={() => verify(u, false)}>
                        Unverify
                      </AdminButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableScroller>
        )}
        <Pagination page={pager.page} pageCount={pager.pageCount} total={pager.total} pageSize={pager.pageSize} onPage={pager.setPage} noun="verified tutors" />
      </OpsPanel>

      <ReasonModal
        open={!!suspending}
        title={`Suspend ${suspending?.fullName ?? ''}?`}
        description="They are signed out, cannot sign in, and their profile is hidden from search and booking. You can reactivate them from their profile."
        confirmLabel="Suspend tutor"
        placeholder="e.g. Fake qualifications in profile"
        onClose={() => setSuspending(null)}
        onConfirm={async (reason) => {
          if (!suspending) return;
          await services.admin.suspendUser(suspending.id, reason);
          toast(`${suspending.fullName} has been suspended.`, 'success');
          setSuspending(null);
          onChanged();
        }}
      />
      {requesting ? (
        <RequestChangesModal
          user={requesting}
          onClose={() => setRequesting(null)}
          onDone={(updated) => {
            toast(`Change request sent to ${updated.fullName}.`, 'success');
            setRequesting(null);
            onChanged();
          }}
        />
      ) : null}
      <UserDrawer userId={drawer.id} onClose={drawer.close} onChanged={onChanged} />
    </div>
  );
}

function Fact({ icon: Icon, children }: { icon: typeof MapPin; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
      <span className="truncate">{children}</span>
    </div>
  );
}

function FeatureToggle({ on, loading, disabled, reason, onToggle, name }: { on: boolean; loading: boolean; disabled: boolean; reason?: string; onToggle: () => void; name: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Feature ${name}`}
      title={reason}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-full border px-2.5 text-xs font-medium transition disabled:opacity-60',
        on ? 'border-violet-200 bg-violet-50 text-[#7c3aed]' : 'border-slate-200 bg-white text-slate-500 hover:text-slate-900',
      )}
    >
      <span className={cn('relative h-4 w-7 rounded-full transition', on ? 'bg-[#7c3aed]' : 'bg-slate-300', loading && 'animate-pulse')}>
        <span className={cn('absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all', on ? 'left-3.5' : 'left-0.5')} />
      </span>
      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
      {on ? 'Featured' : 'Feature'}
    </button>
  );
}
