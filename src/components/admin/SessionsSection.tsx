import { useMemo, useState } from 'react';
import { BadgeCheck, CalendarRange, CheckCircle2, Coins, Landmark, Layers, SearchX, Wallet } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { formatDate, formatDuration, formatRelative, formatTime, formatUGX } from '@/utils/format';
import type { AppError } from '@/utils/apiError';
import type { SessionStatus } from '@/types';
import type { AdminSession } from '@/services/admin.types';
import { AdminError, SegmentedControl, StatusPill } from './ui';
import { downloadCsv } from './csv';
import { SessionDrawer } from './SessionDrawer';
import {
  EmptyState,
  ExportButton,
  FilterChips,
  Kpi,
  KpiGrid,
  OpsPanel,
  OpsSkeleton,
  Pagination,
  ROW,
  SearchField,
  SectionLink,
  SortHeader,
  TD,
  TableScroller,
} from './OpsKit';
import { matchesSearch, onRowKey, plural, sortRows, useDrawerParam, usePagination, useSort } from './OpsLib';

type StatusFilter = 'ALL' | SessionStatus;
type Range = '7' | '30' | 'ALL';
type SortKey = 'subject' | 'student' | 'tutor' | 'when' | 'fee' | 'platformFee' | 'status';

const STATUS_CHIPS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'REQUESTED', label: 'Awaiting tutor' },
  { value: 'ACCEPTED', label: 'Confirmed' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'DISPUTED', label: 'Under review' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'REJECTED', label: 'Declined' },
];

export function SessionsSection({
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
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [range, setRange] = useState<Range>('ALL');
  const [now] = useState(() => Date.now());
  const { sort, toggle } = useSort<SortKey>({ key: 'when', dir: 'desc' });
  const drawer = useDrawerParam('session');

  const all = useMemo(() => sessions ?? [], [sessions]);
  const inRange = useMemo(() => {
    if (range === 'ALL') return all;
    const from = now - Number(range) * 86_400_000;
    return all.filter((s) => s.createdAt && new Date(s.createdAt).getTime() >= from);
  }, [all, range, now]);

  const count = (st: StatusFilter) => (st === 'ALL' ? inRange.length : inRange.filter((s) => s.status === st).length);

  const visible = useMemo(() => {
    const rows = inRange.filter(
      (s) => (status === 'ALL' || s.status === status) && matchesSearch(search, s.subject, s.student.fullName, s.tutor.fullName, s.id),
    );
    return sortRows(rows, sort, (s, key) => {
      switch (key) {
        case 'subject': return s.subject.toLowerCase();
        case 'student': return s.student.fullName.toLowerCase();
        case 'tutor': return s.tutor.fullName.toLowerCase();
        case 'fee': return s.fee ?? 0;
        case 'platformFee': return s.platformFee;
        case 'status': return s.status;
        default: return s.scheduledAt;
      }
    });
  }, [inRange, status, search, sort]);
  const pager = usePagination(visible);

  if (error && !sessions) return <AdminError error={error} onRetry={onRetry} title="Could not load sessions" />;
  if (loading && !sessions) return <OpsSkeleton kpis={4} />;

  const pick = (st: StatusFilter) => {
    setStatus((cur) => (cur === st && st !== 'ALL' ? 'ALL' : st));
    pager.setPage(1);
  };
  if (all.length === 0) {
    return (
      <OpsPanel>
        <EmptyState
          icon={Layers}
          title="No bookings yet"
          action={<SectionLink to="tutors" icon={BadgeCheck} primary>Review tutors</SectionLink>}
        >
          Sessions appear here the moment a student requests a tutor. Students book tutors who have opened weekly availability, and a verified badge is what earns their trust, so vetting tutors is the quickest way to the first booking.
        </EmptyState>
      </OpsPanel>
    );
  }

  const bookedValue = visible.reduce((sum, s) => sum + (s.fee ?? 0), 0);
  const metrics = sessionMetrics(inRange);
  const selected = drawer.id ? all.find((s) => s.id === drawer.id) : undefined;

  const exportCsv = () =>
    downloadCsv(
      `tutorug-sessions-${new Date().toISOString().slice(0, 10)}.csv`,
      visible.map((s) => ({
        ID: s.id,
        Subject: s.subject,
        Student: s.student.fullName,
        'Student email': s.student.email,
        Tutor: s.tutor.fullName,
        Scheduled: s.scheduledAt,
        Minutes: s.durationMinutes ?? 60,
        Status: s.status,
        'Fee (UGX)': s.fee ?? 0,
        'Platform fee (UGX)': s.platformFee,
        'Tutor net (UGX)': (s.fee ?? 0) - s.platformFee,
        Requested: s.createdAt,
        'Cancelled by': s.cancelledBy,
        'Cancellation reason': s.cancellationReason,
        'Dispute reason': s.disputeReason,
        Resolution: s.disputeResolution,
      })),
    );

  return (
    <div className="space-y-5">
      <KpiGrid cols={4}>
        <Kpi
          label="Booked value"
          value={formatUGX(metrics.bookedValue)}
          hint={metrics.live ? `${plural(metrics.live, 'live booking')} · excl. cancelled` : 'Excludes cancelled and declined'}
          icon={Wallet}
          tone="blue"
        />
        <Kpi
          label="Completion rate"
          value={metrics.completionRate === null ? '—' : `${metrics.completionRate}%`}
          hint={metrics.settled ? `${metrics.completed} of ${plural(metrics.settled, 'finished session')}` : 'No sessions have finished yet'}
          icon={CheckCircle2}
          tone="green"
        />
        <Kpi
          label="Average fee"
          value={metrics.avgFee === null ? '—' : formatUGX(metrics.avgFee)}
          hint={metrics.avgMinutes ? `Avg length ${formatDuration(metrics.avgMinutes)}` : 'Per booking'}
          icon={Coins}
          tone="violet"
        />
        <Kpi
          label="Platform fees earned"
          value={formatUGX(metrics.platformEarned)}
          hint={metrics.platformPending ? `+${formatUGX(metrics.platformPending)} pending` : 'From completed sessions'}
          icon={Landmark}
          tone="orange"
        />
      </KpiGrid>
      {range !== 'ALL' ? (
        <p className="-mt-2 text-xs text-slate-500">Figures cover sessions booked in the last {range} days.</p>
      ) : null}

      <OpsPanel>
        <div className="space-y-3 border-b border-slate-200/70 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <SearchField value={search} onChange={(v) => { setSearch(v); pager.setPage(1); }} placeholder="Search subject, student or tutor" label="Search sessions" />
            <SegmentedControl<Range>
              label="Booked within"
              value={range}
              onChange={(r) => { setRange(r); pager.setPage(1); }}
              options={[
                { value: '7', label: '7 days', icon: CalendarRange },
                { value: '30', label: '30 days' },
                { value: 'ALL', label: 'All time' },
              ]}
            />
            <ExportButton onClick={exportCsv} disabled={visible.length === 0} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <FilterChips<StatusFilter> label="Filter by status" value={status} onChange={pick} options={STATUS_CHIPS.map((c) => ({ ...c, count: count(c.value) }))} />
            {status !== 'ALL' || search ? (
              <p className="text-xs tabular-nums text-slate-500">
                {plural(visible.length, 'match', 'matches')} worth <span className="font-semibold text-slate-900">{formatUGX(bookedValue)}</span>
              </p>
            ) : null}
          </div>
        </div>

        {visible.length === 0 ? (
          <EmptyState icon={all.length === 0 ? Layers : SearchX} title={all.length === 0 ? 'No sessions yet' : 'No sessions match'}>
            {all.length === 0 ? 'Bookings will appear here as students request tutors.' : 'Try a different search, status or date range.'}
          </EmptyState>
        ) : (
          <>
            <div className="hidden md:block">
              <TableScroller minWidth={960}>
                <thead>
                  <tr>
                    <SortHeader label="Subject" column="subject" sort={sort} onSort={toggle} />
                    <SortHeader label="Status" column="status" sort={sort} onSort={toggle} />
                    <SortHeader label="Student" column="student" sort={sort} onSort={toggle} />
                    <SortHeader label="Tutor" column="tutor" sort={sort} onSort={toggle} />
                    <SortHeader label="When" column="when" sort={sort} onSort={toggle} />
                    <SortHeader label="Fee" column="fee" sort={sort} onSort={toggle} align="right" />
                    <SortHeader label="Platform" column="platformFee" sort={sort} onSort={toggle} align="right" />
                  </tr>
                </thead>
                <tbody>
                  {pager.pageRows.map((s) => (
                    <tr key={s.id} tabIndex={0} className={ROW} onClick={() => drawer.open(s.id)} onKeyDown={onRowKey(() => drawer.open(s.id))}>
                      <td className={TD}>
                        <p className="max-w-[14rem] truncate font-medium text-slate-900">{s.subject}</p>
                        <p className="whitespace-nowrap text-xs text-slate-500">booked {formatRelative(s.createdAt)}</p>
                      </td>
                      <td className={`${TD} whitespace-nowrap`}><StatusPill status={s.status} /></td>
                      <td className={TD}><MiniPerson name={s.student.fullName} src={s.student.avatarUrl} /></td>
                      <td className={TD}><MiniPerson name={s.tutor.fullName} src={s.tutor.avatarUrl} /></td>
                      <td className={`${TD} whitespace-nowrap`}>
                        <p className="text-slate-900">{formatDate(s.scheduledAt)}</p>
                        <p className="text-xs tabular-nums text-slate-500">{formatTime(s.scheduledAt)} · {formatDuration(s.durationMinutes)}</p>
                      </td>
                      <td className={`${TD} whitespace-nowrap text-right font-medium tabular-nums text-slate-900`}>{formatUGX(s.fee)}</td>
                      <td className={`${TD} whitespace-nowrap text-right tabular-nums text-slate-500`}>{formatUGX(s.platformFee)}</td>
                    </tr>
                  ))}
                </tbody>
              </TableScroller>
            </div>

            <ul className="divide-y divide-slate-100 md:hidden">
              {pager.pageRows.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => drawer.open(s.id)} className="w-full px-4 py-3.5 text-left transition hover:bg-blue-50/40">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{s.subject}</p>
                        <p className="text-xs text-slate-500">{formatDate(s.scheduledAt)} · {formatTime(s.scheduledAt)} · {formatDuration(s.durationMinutes)}</p>
                      </div>
                      <StatusPill status={s.status} />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600">
                        <Avatar name={s.student.fullName} src={s.student.avatarUrl} size="sm" />
                        <span className="truncate">{s.student.fullName} → {s.tutor.fullName}</span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">{formatUGX(s.fee)}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <Pagination page={pager.page} pageCount={pager.pageCount} total={pager.total} pageSize={pager.pageSize} onPage={pager.setPage} noun="sessions" />
      </OpsPanel>

      <SessionDrawer sessionId={drawer.id} session={selected} loading={loading} onClose={drawer.close} onChanged={onChanged} />
    </div>
  );
}

/** Metrics that are NOT just the status counts the filter chips already show. */
function sessionMetrics(rows: AdminSession[]) {
  const live = rows.filter((s) => s.status !== 'CANCELLED' && s.status !== 'REJECTED');
  const completed = rows.filter((s) => s.status === 'COMPLETED');
  const settled = rows.filter((s) => s.status === 'COMPLETED' || s.status === 'CANCELLED' || s.status === 'DISPUTED').length;
  const bookedValue = live.reduce((sum, s) => sum + (s.fee ?? 0), 0);
  const minutes = live.map((s) => s.durationMinutes ?? 60);
  return {
    live: live.length,
    bookedValue,
    completed: completed.length,
    settled,
    completionRate: settled ? Math.round((completed.length / settled) * 100) : null,
    avgFee: live.length ? Math.round(bookedValue / live.length) : null,
    avgMinutes: minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null,
    platformEarned: completed.reduce((sum, s) => sum + s.platformFee, 0),
    platformPending: rows.filter((s) => s.status === 'REQUESTED' || s.status === 'ACCEPTED').reduce((sum, s) => sum + s.platformFee, 0),
  };
}

function MiniPerson({ name, src }: { name: string; src: string | null }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar name={name} src={src} size="sm" />
      <span className="max-w-[8.5rem] truncate text-slate-800">{name}</span>
    </span>
  );
}
