import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, Ban, BadgeCheck, Scale, SearchX, Sparkles, UserPlus, Users, Wallet } from 'lucide-react';
import { formatDate, formatUGX } from '@/utils/format';
import type { AppError } from '@/utils/apiError';
import type { AdminUser } from '@/services/admin.types';
import { AdminError, RolePill } from './ui';
import { downloadCsv } from './csv';
import { UserDrawer } from './UserDrawer';
import {
  EmptyState,
  ExportButton,
  FilterChips,
  Kpi,
  KpiGrid,
  OpsPanel,
  OpsSkeleton,
  Pagination,
  PersonCell,
  ROW,
  SearchField,
  SortHeader,
  TD,
  TH,
  TableScroller,
  UserBadges,
} from './OpsKit';
import { availableOf, debtOf, matchesSearch, onRowKey, plural, sortRows, useDrawerParam, usePagination, useSort } from './OpsLib';

type Filter = 'ALL' | 'STUDENTS' | 'TUTORS' | 'SUSPENDED' | 'DEBT' | 'UNVERIFIED';
type SortKey = 'name' | 'role' | 'sessions' | 'balance' | 'debt' | 'joined';

const FILTERS: Record<Filter, (u: AdminUser) => boolean> = {
  ALL: () => true,
  STUDENTS: (u) => u.role === 'STUDENT',
  TUTORS: (u) => u.role === 'TUTOR',
  SUSPENDED: (u) => u.suspended,
  DEBT: (u) => debtOf(u) > 0,
  UNVERIFIED: (u) => u.role === 'TUTOR' && !u.verified,
};

export function UsersSection({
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
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const { sort, toggle } = useSort<SortKey>({ key: 'joined', dir: 'desc' });
  const drawer = useDrawerParam('user');
  const [now] = useState(() => Date.now());

  const all = useMemo(() => users ?? [], [users]);
  const counts = useMemo(() => {
    const c = {} as Record<Filter, number>;
    (Object.keys(FILTERS) as Filter[]).forEach((f) => (c[f] = all.filter(FILTERS[f]).length));
    return c;
  }, [all]);

  const metrics = useMemo(() => {
    const monthAgo = now - 30 * 86_400_000;
    const fresh = all.filter((u) => u.createdAt && new Date(u.createdAt).getTime() >= monthAgo);
    const activated = all.filter((u) => u.sessionCount > 0).length;
    const tutors = all.filter((u) => u.role === 'TUTOR').length;
    const students = all.filter((u) => u.role === 'STUDENT').length;
    const escrowTotal = all.reduce((sum, u) => sum + (u.wallet?.escrowBalance ?? 0), 0);
    return {
      newUsers: fresh.length,
      newStudents: fresh.filter((u) => u.role === 'STUDENT').length,
      newTutors: fresh.filter((u) => u.role === 'TUTOR').length,
      activated,
      activationRate: all.length ? Math.round((activated / all.length) * 100) : null,
      ratio: tutors ? students / tutors : null,
      escrowTotal,
      walletTotal: all.reduce((sum, u) => sum + availableOf(u), 0) + escrowTotal,
      debtTotal: all.reduce((sum, u) => sum + debtOf(u), 0),
    };
  }, [all, now]);

  const visible = useMemo(() => {
    const rows = all.filter((u) => FILTERS[filter](u) && matchesSearch(search, u.fullName, u.email, u.phone, u.id));
    return sortRows(rows, sort, (u, key) => {
      switch (key) {
        case 'name': return u.fullName.toLowerCase();
        case 'role': return u.role;
        case 'sessions': return u.sessionCount;
        case 'balance': return availableOf(u);
        case 'debt': return debtOf(u);
        default: return u.createdAt;
      }
    });
  }, [all, filter, search, sort]);
  const pager = usePagination(visible);

  if (error && !users) return <AdminError error={error} onRetry={onRetry} title="Could not load users" />;
  if (loading && !users) return <OpsSkeleton />;

  const setFilterAndReset = (f: Filter) => {
    setFilter((cur) => (cur === f && f !== 'ALL' ? 'ALL' : f));
    pager.setPage(1);
  };

  const exportCsv = () =>
    downloadCsv(
      `tutorug-users-${new Date().toISOString().slice(0, 10)}.csv`,
      visible.map((u) => ({
        ID: u.id,
        Name: u.fullName,
        Email: u.email,
        Phone: u.phone,
        Role: u.role,
        Status: u.suspended ? 'Suspended' : 'Active',
        Verified: u.role === 'TUTOR' ? (u.verified ? 'Yes' : 'No') : '',
        Featured: u.role === 'TUTOR' ? (u.featured ? 'Yes' : 'No') : '',
        Joined: u.createdAt,
        Sessions: u.sessionCount,
        'Available (UGX)': availableOf(u),
        'In escrow (UGX)': u.wallet?.escrowBalance ?? 0,
        'Debt (UGX)': debtOf(u),
      })),
    );

  return (
    <div className="space-y-5">
      <KpiGrid>
        <Kpi
          label="Joined in 30 days"
          value={metrics.newUsers.toLocaleString('en-US')}
          hint={metrics.newUsers ? `${plural(metrics.newStudents, 'student')} · ${plural(metrics.newTutors, 'tutor')}` : 'No sign-ups this month'}
          icon={UserPlus}
          tone="blue"
        />
        <Kpi
          label="Have booked or taught"
          value={metrics.activationRate === null ? '—' : `${metrics.activationRate}%`}
          hint={all.length ? `${metrics.activated} of ${plural(all.length, 'user')}` : 'No users yet'}
          icon={Activity}
          tone="green"
        />
        <Kpi
          label="Students per tutor"
          value={metrics.ratio === null ? '—' : metrics.ratio.toLocaleString('en-US', { maximumFractionDigits: 1 })}
          hint={`${plural(counts.STUDENTS, 'student')} · ${plural(counts.TUTORS, 'tutor')}`}
          icon={Scale}
          tone="violet"
        />
        <Kpi
          label="Held in user wallets"
          value={formatUGX(metrics.walletTotal)}
          hint={metrics.escrowTotal ? `incl. ${formatUGX(metrics.escrowTotal)} in escrow` : 'Available + escrow'}
          icon={Wallet}
          tone="orange"
        />
        <Kpi
          label="Penalty debt owed"
          value={formatUGX(metrics.debtTotal)}
          hint={counts.DEBT ? `by ${plural(counts.DEBT, 'user')}` : 'Nobody owes anything'}
          icon={AlertTriangle}
          tone="red"
        />
      </KpiGrid>

      <OpsPanel>
        <div className="space-y-3 border-b border-slate-200/70 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <SearchField value={search} onChange={(v) => { setSearch(v); pager.setPage(1); }} placeholder="Search name, email, phone or ID" label="Search users" />
            <ExportButton onClick={exportCsv} disabled={visible.length === 0} />
          </div>
          <FilterChips<Filter>
            label="Filter users"
            value={filter}
            onChange={setFilterAndReset}
            options={[
              { value: 'ALL', label: 'All', count: counts.ALL },
              { value: 'STUDENTS', label: 'Students', count: counts.STUDENTS },
              { value: 'TUTORS', label: 'Tutors', count: counts.TUTORS },
              { value: 'SUSPENDED', label: 'Suspended', count: counts.SUSPENDED, icon: Ban },
              { value: 'DEBT', label: 'In debt', count: counts.DEBT, icon: AlertTriangle },
              { value: 'UNVERIFIED', label: 'Unverified tutors', count: counts.UNVERIFIED, icon: BadgeCheck },
            ]}
          />
        </div>

        {visible.length === 0 ? (
          <EmptyState icon={all.length === 0 ? Users : SearchX} title={all.length === 0 ? 'Nobody has registered yet' : 'No users match'}>
            {all.length === 0 ? 'New sign-ups will appear here.' : 'Try a different search or filter.'}
          </EmptyState>
        ) : (
          <>
            <div className="hidden md:block">
              <TableScroller minWidth={980}>
                <thead>
                  <tr>
                    <SortHeader label="User" column="name" sort={sort} onSort={toggle} />
                    <SortHeader label="Role" column="role" sort={sort} onSort={toggle} />
                    <th className={TH}>Status</th>
                    <SortHeader label="Sessions" column="sessions" sort={sort} onSort={toggle} align="right" />
                    <SortHeader label="Wallet" column="balance" sort={sort} onSort={toggle} align="right" />
                    <SortHeader label="Debt" column="debt" sort={sort} onSort={toggle} align="right" />
                    <SortHeader label="Joined" column="joined" sort={sort} onSort={toggle} />
                  </tr>
                </thead>
                <tbody>
                  {pager.pageRows.map((u) => (
                    <tr
                      key={u.id}
                      tabIndex={0}
                      className={ROW}
                      onClick={() => drawer.open(u.id)}
                      onKeyDown={onRowKey(() => drawer.open(u.id))}
                    >
                      <td className={TD}>
                        <PersonCell
                          name={u.fullName}
                          email={u.email}
                          src={u.avatarUrl}
                          meta={u.featured ? <Sparkles className="h-3.5 w-3.5 text-[#7c3aed]" aria-label="Featured" /> : null}
                        />
                      </td>
                      <td className={TD}><RolePill role={u.role} /></td>
                      <td className={TD}><UserBadges user={u} compact /></td>
                      <td className={`${TD} text-right tabular-nums ${u.sessionCount === 0 ? 'text-slate-400' : ''}`}>{u.sessionCount.toLocaleString('en-US')}</td>
                      <td className={`${TD} whitespace-nowrap text-right tabular-nums ${availableOf(u) === 0 ? 'text-slate-400' : ''}`}>
                        {formatUGX(availableOf(u))}
                        {(u.wallet?.escrowBalance ?? 0) > 0 ? (
                          <span className="block text-xs text-slate-500">{formatUGX(u.wallet!.escrowBalance)} held</span>
                        ) : null}
                      </td>
                      <td className={`${TD} whitespace-nowrap text-right tabular-nums`}>
                        {debtOf(u) > 0 ? <span className="font-medium text-rose-600">{formatUGX(debtOf(u))}</span> : <span className="text-slate-300">—</span>}
                      </td>
                      <td className={`${TD} whitespace-nowrap text-slate-500`}>{formatDate(u.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </TableScroller>
            </div>

            <ul className="divide-y divide-slate-100 md:hidden">
              {pager.pageRows.map((u) => (
                <li key={u.id}>
                  <button type="button" onClick={() => drawer.open(u.id)} className="w-full px-4 py-3.5 text-left transition hover:bg-blue-50/40">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1"><PersonCell name={u.fullName} email={u.email} src={u.avatarUrl} /></div>
                      <RolePill role={u.role} />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pl-12">
                      <UserBadges user={u} compact />
                      <span className="text-xs tabular-nums text-slate-500">
                        {plural(u.sessionCount, 'session')} · {formatUGX(availableOf(u))}
                        {debtOf(u) > 0 ? <span className="text-rose-600"> · owes {formatUGX(debtOf(u))}</span> : null}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <Pagination page={pager.page} pageCount={pager.pageCount} total={pager.total} pageSize={pager.pageSize} onPage={pager.setPage} noun="users" />
      </OpsPanel>

      <UserDrawer userId={drawer.id} onClose={drawer.close} onChanged={onChanged} />
    </div>
  );
}
