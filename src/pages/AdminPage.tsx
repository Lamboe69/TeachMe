import { useMemo, useState } from 'react';
import {
  ArrowUpRight, Banknote, CheckCircle2, Clock, Download,
  LayoutDashboard, RefreshCw, Search, ShieldCheck, Users, Wallet as WalletIcon, XCircle,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { SessionStatusBadge } from '@/components/session/SessionStatusBadge';
import { Skeleton } from '@/components/ui/Spinner';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useToast } from '@/context/ToastContext';
import { toAppError } from '@/utils/apiError';
import { formatDate, formatDateTime, formatUGX } from '@/utils/format';
import * as adminService from '@/services/demo/admin.service';
import type { AdminSession, AdminUser } from '@/services/admin.types';

type Tab = 'overview' | 'revenue' | 'users' | 'sessions';

const TABS: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'revenue', label: 'Revenue', icon: Banknote },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'sessions', label: 'Sessions', icon: CheckCircle2 },
];

const cardStyle = { background: 'rgba(21,88,201,0.08)', border: '1px solid rgba(21,88,201,0.25)' };

// ── Tiny SVG bar chart ────────────────────────────────────────────────────────

function BarChart({ data, valueKey, color = '#D4FF24' }: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[];
  valueKey: string;
  color?: string;
}) {
  const values = data.map((d) => Number(d[valueKey]) || 0);
  const max = Math.max(...values, 1);
  const W = 320; const H = 80; const gap = 6;
  const barW = (W - gap * (data.length - 1)) / data.length;

  return (
    <svg viewBox={`0 0 ${W} ${H + 20}`} className="w-full" aria-hidden="true">
      {data.map((d, i) => {
        const h = Math.max(4, (values[i] / max) * H);
        const x = i * (barW + gap);
        const y = H - h;
        return (
          <g key={i}>
            <rect x={x} y={y} width={barW} height={h} rx={3} fill={color} opacity={0.85} />
            <text x={x + barW / 2} y={H + 14} textAnchor="middle" fontSize={9} fill="rgba(255,255,255,0.4)">
              {String(d.month ?? d.label ?? i + 1)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ── Sparkline ─────────────────────────────────────────────────────────────────

function Sparkline({ values, color = '#D4FF24' }: { values: number[]; color?: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const W = 120; const H = 36;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * W;
    const y = H - (v / max) * H;
    return `${x},${y}`;
  }).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-20 h-9" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// ── Donut ─────────────────────────────────────────────────────────────────────

function DonutChart({ slices }: { slices: { label: string; value: number; color: string }[] }) {
  const total = slices.reduce((s, d) => s + d.value, 0) || 1;
  const R = 40; const cx = 50; const cy = 50; const stroke = 14;
  const circ = 2 * Math.PI * R;

  // Pre-compute cumulative offsets so we never mutate a variable during render.
  const offsets = slices.reduce<number[]>((acc, s) => {
    const prev = acc.length > 0 ? acc[acc.length - 1] : 0;
    const dash = (s.value / total) * circ;
    acc.push(prev + dash);
    return acc;
  }, []);

  return (
    <svg viewBox="0 0 100 100" className="w-24 h-24" aria-hidden="true">
      {slices.map((s, i) => {
        const dash = (s.value / total) * circ;
        const offset = i === 0 ? 0 : offsets[i - 1];
        return (
          <circle
            key={i}
            cx={cx} cy={cy} r={R}
            fill="none"
            stroke={s.color}
            strokeWidth={stroke}
            strokeDasharray={`${dash} ${circ - dash}`}
            strokeDashoffset={-offset}
            transform="rotate(-90 50 50)"
            opacity={0.9}
          />
        );
      })}
    </svg>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function AdminPage() {
  const [tab, setTab] = useState<Tab>('overview');

  return (
    <AppShell title="Admin">
      <div className="container-page py-8 sm:py-12">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="h-5 w-5" style={{ color: '#D4FF24' }} />
              <p className="text-sm font-semibold" style={{ color: '#D4FF24' }}>Admin Panel</p>
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">TutorUG Dashboard</h1>
            <p className="mt-1 text-white/50 text-sm">Platform overview, revenue and user management.</p>
          </div>
        </div>

        <div role="tablist" className="mb-8 flex flex-wrap gap-2">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition"
                style={active
                  ? { background: '#D4FF24', color: '#030407' }
                  : { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(21,88,201,0.3)', color: 'rgba(255,255,255,0.6)' }}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </div>

        {tab === 'overview' && <OverviewTab />}
        {tab === 'revenue' && <RevenueTab />}
        {tab === 'users' && <UsersTab />}
        {tab === 'sessions' && <SessionsTab />}
      </div>
    </AppShell>
  );
}

// ── Overview ──────────────────────────────────────────────────────────────────

function OverviewTab() {
  const { data: stats, loading, reload } = useAsyncData(() => adminService.getStats(), []);
  const { data: monthly, loading: mLoading } = useAsyncData(() => adminService.getMonthlyRevenue(), []);

  const donutSlices = [
    { label: 'Completed', value: stats?.completedSessions ?? 0, color: '#4ade80' },
    { label: 'Cancelled', value: stats?.cancelledSessions ?? 0, color: '#f87171' },
    { label: 'Active', value: (stats?.totalSessions ?? 0) - (stats?.completedSessions ?? 0) - (stats?.cancelledSessions ?? 0), color: '#7eb3ff' },
  ];

  const tiles = [
    { label: 'Platform balance', value: formatUGX(stats?.platformWalletBalance), icon: WalletIcon, accent: '#D4FF24', spark: monthly?.map((m) => m.revenue) },
    { label: 'Total revenue', value: formatUGX(stats?.totalRevenue), icon: Banknote, accent: '#D4FF24', spark: monthly?.map((m) => m.revenue) },
    { label: 'Held in escrow', value: formatUGX(stats?.pendingEscrow), icon: Clock, accent: '#f59e0b', spark: undefined },
    { label: 'Total sessions', value: String(stats?.totalSessions ?? 0), icon: CheckCircle2, accent: '#7eb3ff', spark: monthly?.map((m) => m.sessions) },
    { label: 'Completed', value: String(stats?.completedSessions ?? 0), icon: CheckCircle2, accent: '#4ade80', spark: undefined },
    { label: 'Cancelled', value: String(stats?.cancelledSessions ?? 0), icon: XCircle, accent: '#f87171', spark: undefined },
    { label: 'Active tutors', value: String(stats?.activeTutors ?? 0), icon: Users, accent: '#a78bfa', spark: undefined },
    { label: 'Total users', value: String(stats?.totalUsers ?? 0), icon: Users, accent: '#7eb3ff', spark: undefined },
  ];

  if (loading) return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(({ label, value, icon: Icon, accent, spark }) => (
          <div key={label} className="rounded-2xl p-5" style={cardStyle}>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-white/50">{label}</p>
              <div className="grid h-9 w-9 place-items-center rounded-lg" style={{ background: `${accent}18` }}>
                <Icon className="h-4 w-4" style={{ color: accent }} />
              </div>
            </div>
            <p className="text-2xl font-black text-white">{value}</p>
            {spark && !mLoading && <Sparkline values={spark} color={accent} />}
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl p-5" style={cardStyle}>
          <p className="text-xs font-semibold text-white/50 mb-4">Monthly revenue (UGX) — last 6 months</p>
          {mLoading
            ? <Skeleton className="h-24 rounded-xl" />
            : <BarChart data={monthly ?? []} valueKey="revenue" color="#D4FF24" />}
        </div>
        <div className="rounded-2xl p-5 flex flex-col items-center justify-center gap-4" style={cardStyle}>
          <p className="text-xs font-semibold text-white/50 self-start">Session breakdown</p>
          <DonutChart slices={donutSlices} />
          <ul className="space-y-1 self-start w-full">
            {donutSlices.map((s) => (
              <li key={s.label} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
                  <span className="text-white/60">{s.label}</span>
                </span>
                <span className="font-bold text-white">{s.value}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex justify-end">
        <Button variant="outline" size="sm" leftIcon={RefreshCw} onClick={reload}>Refresh</Button>
      </div>
    </div>
  );
}

// ── Revenue ───────────────────────────────────────────────────────────────────

function RevenueTab() {
  const toast = useToast();
  const { data: wallet, loading, reload } = useAsyncData(() => adminService.getPlatformWallet(), []);
  const { data: txns, loading: txnLoading } = useAsyncData(() => adminService.listTransactions(), []);
  const { data: monthly, loading: mLoading } = useAsyncData(() => adminService.getMonthlyRevenue(), []);

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const platformTxns = useMemo(
    () => (txns ?? []).filter((t) => t.userId === 'admin-001'),
    [txns],
  );

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const numeric = Math.round(Number(amount.replace(/\D/g, '')));
    if (!numeric || numeric < 1000) { setFormError('Enter at least UGX 1,000.'); return; }
    if (!phone.trim()) { setFormError('Enter a mobile money number.'); return; }
    setSubmitting(true);
    try {
      await adminService.withdrawPlatformFunds(numeric, phone.trim());
      toast.success('Withdrawal sent', `${formatUGX(numeric)} is on its way.`);
      setWithdrawOpen(false);
      setAmount(''); setPhone('');
      reload();
    } catch (err) {
      setFormError(toAppError(err).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Platform wallet card */}
      <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8" style={{ background: 'linear-gradient(135deg, #1558C9 0%, #0d3d8a 60%, #030407 100%)' }}>
        <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full" style={{ background: 'rgba(212,255,36,0.08)' }} />
        <div className="relative">
          <p className="text-sm font-semibold text-white/60 flex items-center gap-2">
            <WalletIcon className="h-4 w-4" /> Platform wallet
          </p>
          <p className="mt-3 text-4xl font-black text-white">
            {loading ? 'UGX —' : formatUGX(wallet?.availableBalance ?? 0)}
          </p>
          <p className="mt-1 text-sm text-white/50">Available to withdraw to mobile money</p>
          <div className="mt-6">
            <Button onClick={() => setWithdrawOpen(true)} disabled={loading || (wallet?.availableBalance ?? 0) < 1000}>
              <ArrowUpRight className="h-4 w-4 mr-2" /> Withdraw funds
            </Button>
          </div>
        </div>
      </div>

      {/* Monthly revenue bar chart */}
      <div className="rounded-2xl p-5" style={cardStyle}>
        <p className="text-xs font-semibold text-white/50 mb-4">Monthly platform revenue — last 6 months</p>
        {mLoading
          ? <Skeleton className="h-24 rounded-xl" />
          : <BarChart data={monthly ?? []} valueKey="revenue" color="#D4FF24" />}
      </div>

      {/* Transaction history */}
      <Card className="p-6">
        <h2 className="text-base font-bold text-white mb-4">Platform transactions</h2>
        {txnLoading ? (
          <div className="space-y-3">{[0,1,2].map(i => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
        ) : platformTxns.length === 0 ? (
          <p className="text-sm text-white/40 py-8 text-center">No platform transactions yet.</p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {platformTxns.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{t.description}</p>
                  <p className="text-xs text-white/40">{formatDate(t.createdAt)} · {t.reference}</p>
                </div>
                <p className={`text-sm font-black shrink-0 ${t.amount > 0 ? 'text-[#D4FF24]' : 'text-white'}`}>
                  {t.amount > 0 ? '+' : '−'}{formatUGX(Math.abs(t.amount))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Withdraw dialog */}
      <Dialog
        open={withdrawOpen}
        onClose={submitting ? () => undefined : () => setWithdrawOpen(false)}
        title="Withdraw platform funds"
        size="sm"
        footer={
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setWithdrawOpen(false)} disabled={submitting}>Cancel</Button>
            <Button type="submit" form="admin-withdraw-form" loading={submitting}>Withdraw</Button>
          </div>
        }
      >
        <form id="admin-withdraw-form" onSubmit={handleWithdraw} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-white/60 mb-1">Amount (UGX)</label>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
              placeholder="50,000"
              className="h-12 w-full rounded-xl px-4 text-xl font-black text-white outline-none"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(21,88,201,0.4)' }}
              autoFocus
            />
            <p className="mt-1 text-xs text-white/40">Available: {formatUGX(wallet?.availableBalance ?? 0)}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-white/60 mb-1">Mobile money number</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+256 7XX XXX XXX"
              className="h-12 w-full rounded-xl px-4 text-sm text-white outline-none"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(21,88,201,0.4)' }}
            />
          </div>
          {formError && (
            <p className="rounded-xl p-3 text-sm" style={{ background: 'rgba(255,60,60,0.1)', color: '#ff8080' }}>{formError}</p>
          )}
        </form>
      </Dialog>
    </div>
  );
}

// ── Users ─────────────────────────────────────────────────────────────────────

function UsersTab() {
  const { data: users, loading } = useAsyncData(() => adminService.listUsers(), []);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'STUDENT' | 'TUTOR'>('ALL');

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (users ?? []).filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!needle) return true;
      return `${u.fullName} ${u.email}`.toLowerCase().includes(needle);
    });
  }, [users, search, roleFilter]);

  function exportCsv() {
    const rows = (users ?? []).map((u) => [u.id, u.fullName, u.email, u.role, formatUGX(u.wallet?.availableBalance ?? 0), String(u.sessionCount), u.createdAt ?? '']);
    const csv = [['ID','Name','Email','Role','Wallet Balance','Sessions','Joined'], ...rows]
      .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'tutorug-users.csv';
    a.click();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search users…"
            className="h-11 w-full rounded-xl pl-9 pr-4 text-sm text-white placeholder-white/25 outline-none"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(21,88,201,0.35)' }} />
        </div>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
          className="h-11 rounded-xl px-4 text-sm font-semibold text-white outline-none"
          style={{ background: '#1a2540', border: '1px solid rgba(21,88,201,0.35)', colorScheme: 'dark' }}>
          <option value="ALL" style={{ background: '#1a2540' }}>All roles</option>
          <option value="STUDENT" style={{ background: '#1a2540' }}>Students</option>
          <option value="TUTOR" style={{ background: '#1a2540' }}>Tutors</option>
        </select>
        <Button variant="outline" size="sm" leftIcon={Download} onClick={exportCsv}>Export</Button>
      </div>

      {loading ? (
        <div className="space-y-3">{[0,1,2,3].map(i => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
      ) : (
        <Card className="overflow-hidden p-0">
          {visible.length === 0 ? (
            <p className="py-12 text-center text-sm text-white/40">No users match your search.</p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {visible.map((u: AdminUser) => (
                <li key={u.id} className="flex flex-wrap items-center gap-4 px-6 py-4">
                  <Avatar name={u.fullName} src={u.avatarUrl} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white text-sm">{u.fullName}</p>
                    <p className="text-xs text-white/45 truncate">{u.email}</p>
                    <p className="text-xs text-white/30 mt-0.5">Joined {formatDate(u.createdAt)} · {u.sessionCount} session{u.sessionCount !== 1 ? 's' : ''}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Badge tone={u.role === 'TUTOR' ? 'accepted' : 'pending'}>{u.role}</Badge>
                    <div className="text-right">
                      <p className="text-xs text-white/40">Wallet</p>
                      <p className="text-sm font-bold text-white">{formatUGX(u.wallet?.availableBalance ?? 0)}</p>
                    </div>
                    {(u.wallet?.debtBalance ?? 0) > 0 && (
                      <div className="text-right">
                        <p className="text-xs" style={{ color: '#ff8080' }}>Debt</p>
                        <p className="text-sm font-bold" style={{ color: '#ff8080' }}>{formatUGX(u.wallet!.debtBalance)}</p>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

// ── Sessions ──────────────────────────────────────────────────────────────────

function SessionsTab() {
  const { data: sessions, loading } = useAsyncData(() => adminService.listSessions(), []);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (sessions ?? []).filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (!needle) return true;
      return `${s.student.fullName} ${s.tutor.fullName} ${s.subject}`.toLowerCase().includes(needle);
    });
  }, [sessions, search, statusFilter]);

  function exportCsv() {
    const rows = (sessions ?? []).map((s) => [
      s.id, s.student.fullName, s.tutor.fullName, s.subject,
      s.status, formatUGX(s.fee), formatUGX(s.platformFee), formatDateTime(s.scheduledAt),
    ]);
    const csv = [['ID','Student','Tutor','Subject','Status','Fee','Platform Fee','Scheduled'], ...rows]
      .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'tutorug-sessions.csv';
    a.click();
  }

  const statuses = ['ALL', 'REQUESTED', 'ACCEPTED', 'COMPLETED', 'CANCELLED', 'REJECTED'];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sessions…"
            className="h-11 w-full rounded-xl pl-9 pr-4 text-sm text-white placeholder-white/25 outline-none"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(21,88,201,0.35)' }} />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="h-11 rounded-xl px-4 text-sm font-semibold text-white outline-none"
          style={{ background: '#1a2540', border: '1px solid rgba(21,88,201,0.35)', colorScheme: 'dark' }}>
          {statuses.map((s) => (
            <option key={s} value={s} style={{ background: '#1a2540' }}>{s === 'ALL' ? 'All statuses' : s.charAt(0) + s.slice(1).toLowerCase()}</option>
          ))}
        </select>
        <Button variant="outline" size="sm" leftIcon={Download} onClick={exportCsv}>Export</Button>
      </div>

      {loading ? (
        <div className="space-y-3">{[0,1,2,3].map(i => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : (
        <Card className="overflow-hidden p-0">
          {visible.length === 0 ? (
            <p className="py-12 text-center text-sm text-white/40">No sessions match your filter.</p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {visible.map((s: AdminSession) => (
                <li key={s.id} className="flex flex-wrap items-start gap-4 px-6 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <SessionStatusBadge status={s.status} />
                      <span className="text-sm font-semibold text-white">{s.subject}</span>
                    </div>
                    <p className="text-xs text-white/50">{s.student.fullName} → {s.tutor.fullName}</p>
                    <p className="text-xs text-white/30 mt-0.5">{formatDateTime(s.scheduledAt)}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-white">{formatUGX(s.fee)}</p>
                    <p className="text-xs text-white/40">fee</p>
                    {s.platformFee > 0 && (
                      <p className="text-xs mt-1" style={{ color: '#D4FF24' }}>+{formatUGX(s.platformFee)} platform</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
