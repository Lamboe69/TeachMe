import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Banknote, Download, Landmark, PiggyBank, Receipt, Search, Wallet as WalletIcon } from 'lucide-react';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import { downloadCsv, toCsv } from '@/utils/csv';
import { formatUGX } from '@/utils/format';
import { checkMobileMoneyPhone, parseUgxAmount } from '@/utils/mobileMoney';
import { cn } from '@/utils/cn';
import type { AppError } from '@/utils/apiError';
import type { Wallet, WalletTransaction } from '@/types';
import type { AdminStats } from '@/services/admin.types';
import { absoluteTime, balanceOverTime, ledgerByType, ledgerTypeLabel, monthToDateChange, relativeTime, revenuePerMonth } from './analytics';
import { ChartCard, ColumnChart, LineChart, RankedBars } from './charts';
import { SERIES } from './palette';
import {
  AdminButton,
  AdminError,
  AdminModal,
  AdminSkeleton,
  EmptyState,
  FilterChips,
  StatTile,
  useAdminToast,
} from './ui';

const ugx = (v: number) => `UGX ${v.toLocaleString('en-US')}`;
const PAGE_SIZE = 25;

export function RevenueSection({
  stats,
  wallet,
  ledger,
  loading,
  error,
  onRetry,
  onChanged,
}: {
  stats: AdminStats | null;
  wallet: Wallet | null;
  ledger: WalletTransaction[] | null;
  loading: boolean;
  error: AppError | null;
  onRetry: () => void;
  onChanged: () => void;
}) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState<string>('ALL');
  const [page, setPage] = useState(0);
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const entries = useMemo(() => ledger ?? [], [ledger]);
  const monthly = useMemo(() => revenuePerMonth(entries, 12), [entries]);
  const balance = useMemo(() => balanceOverTime(entries), [entries]);
  const byType = useMemo(() => ledgerByType(entries), [entries]);
  const paidOut = entries.filter((t) => t.type === 'WITHDRAWAL').reduce((sum, t) => sum - t.amount, 0);
  const thisMonth = monthly[monthly.length - 1]?.value ?? 0;
  const monthDelta = monthToDateChange(ledger ?? []);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return entries.filter((t) => {
      if (type !== 'ALL' && t.type !== type) return false;
      return !needle || `${t.description} ${t.reference ?? ''} ${ledgerTypeLabel(t.type)}`.toLowerCase().includes(needle);
    });
  }, [entries, search, type]);

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  if (error && !ledger) return <AdminError error={error} onRetry={onRetry} title="Could not load the platform ledger" />;
  if (loading && !ledger) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <AdminSkeleton key={i} className="h-36" />
          ))}
        </div>
        <AdminSkeleton className="h-80" />
      </div>
    );
  }

  const exportCsv = () => {
    downloadCsv(
      'tutorug-platform-ledger.csv',
      toCsv(
        ['Date', 'Type', 'Description', 'Reference', 'Amount (UGX)', 'Balance after (UGX)', 'Session'],
        visible.map((t) => [
          t.createdAt ?? '',
          ledgerTypeLabel(t.type),
          t.description,
          t.reference ?? '',
          String(t.amount),
          String(t.balanceAfter),
          t.sessionId ?? '',
        ]),
      ),
    );
  };

  const available = wallet?.availableBalance ?? 0;
  const noMoney = entries.length === 0 && (stats?.totalRevenue ?? 0) === 0;
  const incomeByType = byType
    .filter((r) => r.incoming > 0)
    .map((r) => ({ key: r.type, label: r.label, value: r.incoming, detail: `${r.count} entr${r.count === 1 ? 'y' : 'ies'}` }));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="admin-hero flex flex-col justify-between rounded-2xl p-5 text-white shadow-[0_16px_40px_-20px_rgba(37,99,235,0.8)] sm:col-span-2 xl:col-span-1">
          <div className="relative z-10">
            <p className="flex items-center gap-2 text-[13px] font-medium text-blue-100">
              <Landmark className="h-4 w-4" aria-hidden="true" />
              Available to withdraw
            </p>
            <p className="mt-2 text-[28px] font-semibold leading-tight tracking-tight tabular-nums">{formatUGX(available)}</p>
            <p className="mt-1 text-xs text-blue-100/80">Platform wallet balance</p>
          </div>
          <button
            type="button"
            className="relative z-10 mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-[#1e3a8a] shadow-sm transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={available < 1000}
            onClick={() => setWithdrawOpen(true)}
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            Withdraw to mobile money
          </button>
          {available < 1000 ? <p className="relative z-10 mt-2 text-center text-[11px] text-blue-100/80">Withdrawals start at UGX 1,000</p> : null}
        </div>
        {noMoney ? (
          <MoneyFlowExplainer />
        ) : (
        <>
        <StatTile label="Revenue, all time" value={formatUGX(stats?.totalRevenue ?? 0)} hint="Fees and penalty shares" icon={Banknote} iconTone="emerald" />
        <StatTile
          label="Revenue this month"
          value={formatUGX(thisMonth)}
          delta={monthDelta === null ? null : { value: monthDelta, period: 'same days last month' }}
          hint="Since the 1st, Kampala time"
          icon={PiggyBank}
        />
        <StatTile label="Paid out" value={formatUGX(paidOut)} hint="Withdrawn to mobile money" icon={WalletIcon} iconTone="slate" />
        </>
        )}
      </div>

      {noMoney ? null : (
      <>
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Revenue by month"
          subtitle="Platform income per month, last 12 months (UGX)"
          table={[['Month', 'Revenue (UGX)'], ...monthly.map((p) => [p.label, p.value.toLocaleString('en-US')])]}
        >
          <ColumnChart points={monthly} format={ugx} emptyMessage="No revenue yet" />
        </ChartCard>
        <ChartCard
          title="Where income comes from"
          subtitle="Money in, by ledger entry type (UGX)"
          table={[
            ['Type', 'In (UGX)', 'Out (UGX)', 'Entries'],
            ...byType.map((r) => [r.label, r.incoming.toLocaleString('en-US'), r.outgoing.toLocaleString('en-US'), r.count]),
          ]}
        >
          <RankedBars items={incomeByType} format={ugx} color={SERIES[2]} emptyMessage="No income yet" />
          {paidOut > 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
              Paid out so far: <span className="font-semibold text-slate-700 tabular-nums">{formatUGX(paidOut)}</span>
            </p>
          ) : null}
        </ChartCard>
      </div>

      <ChartCard
        title="Platform balance over time"
        subtitle="Balance after each ledger entry (UGX)"
        table={[['Date', 'Balance (UGX)'], ...balance.map((p) => [p.label, p.value.toLocaleString('en-US')])]}
      >
        <LineChart points={balance} format={ugx} height={200} emptyMessage="The balance chart appears after the first ledger entries" />
      </ChartCard>

      <section className="admin-card overflow-hidden" aria-labelledby="ledger-title">
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
          <div>
            <h3 id="ledger-title" className="font-semibold tracking-tight">
              Platform ledger
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">Every fee, penalty share, adjustment and payout. The balance column always matches the wallet.</p>
          </div>
          <AdminButton icon={Download} onClick={exportCsv} disabled={visible.length === 0}>
            Export CSV
          </AdminButton>
        </div>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center">
          <div className="relative lg:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              className="admin-input pl-9"
              placeholder="Search description or reference"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              aria-label="Search ledger"
            />
          </div>
          <FilterChips
            label="Entry type"
            value={type}
            onChange={(v) => {
              setType(v);
              setPage(0);
            }}
            options={[
              { value: 'ALL', label: 'All', count: entries.length },
              ...byType.map((r) => ({ value: r.type, label: r.label, count: r.count })),
            ]}
          />
        </div>
        {visible.length === 0 ? (
          <EmptyState icon={Receipt} title={entries.length === 0 ? 'No ledger entries yet' : 'No matching entries'}>
            {entries.length === 0 ? 'Fees appear here when sessions complete.' : 'Try a different search or entry type.'}
          </EmptyState>
        ) : (
          <>
            <div className="admin-scroll max-h-[640px] overflow-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="sticky top-0 z-[1] bg-slate-50/95 text-left text-xs font-medium text-slate-500 backdrop-blur">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Date</th>
                    <th className="px-5 py-2.5 font-medium">Type</th>
                    <th className="px-5 py-2.5 font-medium">Description</th>
                    <th className="px-5 py-2.5 text-right font-medium">Amount</th>
                    <th className="px-5 py-2.5 text-right font-medium">Balance after</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageRows.map((t) => (
                    <tr key={t.id} className="transition hover:bg-blue-50/40">
                      <td className="whitespace-nowrap px-5 py-3">
                        <p className="text-slate-900">{relativeTime(t.createdAt)}</p>
                        <p className="text-xs text-slate-400">{absoluteTime(t.createdAt)}</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
                            t.amount >= 0 ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-700 ring-slate-200',
                          )}
                        >
                          {t.amount >= 0 ? (
                            <ArrowDownLeft className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          )}
                          {ledgerTypeLabel(t.type)}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <p className="text-slate-900">{t.description}</p>
                        {t.reference ? <p className="text-xs text-slate-400">{t.reference}</p> : null}
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums',
                          t.amount >= 0 ? 'text-emerald-700' : 'text-slate-900',
                        )}
                      >
                        {t.amount >= 0 ? '+' : '−'}
                        {formatUGX(Math.abs(t.amount))}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums text-slate-500">{formatUGX(t.balanceAfter)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              <span className="tabular-nums">
                {safePage * PAGE_SIZE + 1}–{Math.min(visible.length, (safePage + 1) * PAGE_SIZE)} of {visible.length}
              </span>
              <div className="flex gap-2">
                <AdminButton size="sm" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                  Previous
                </AdminButton>
                <AdminButton size="sm" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>
                  Next
                </AdminButton>
              </div>
            </div>
          </>
        )}
      </section>
      </>
      )}

      <WithdrawModal
        open={withdrawOpen}
        available={available}
        onClose={() => setWithdrawOpen(false)}
        onDone={() => {
          setWithdrawOpen(false);
          onChanged();
        }}
      />
    </div>
  );
}

function WithdrawModal({
  open,
  available,
  onClose,
  onDone,
}: {
  open: boolean;
  available: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const { toast } = useAdminToast();
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const value = parseUgxAmount(amount);
    if (value === null || value < 1000) return setError('Enter a whole amount of at least UGX 1,000.');
    if (value > available) return setError('You cannot withdraw more than the available balance.');
    const phoneCheck = checkMobileMoneyPhone(phone);
    if (!phoneCheck.ok) return setError(phoneCheck.error);
    setSubmitting(true);
    try {
      await services.admin.withdrawPlatformFunds(value, phoneCheck.phone);
      toast(`Withdrawal sent: ${formatUGX(value)} is on its way.`);
      setAmount('');
      setPhone('');
      onDone();
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={() => (submitting ? undefined : onClose())}
      title="Withdraw platform funds"
      icon={Landmark}
      description={`Available: ${formatUGX(available)}. The payout is recorded in the platform ledger.`}
      footer={
        <>
          <AdminButton onClick={onClose} disabled={submitting}>Cancel</AdminButton>
          <AdminButton variant="primary" type="submit" form="admin-withdraw-form" loading={submitting}>Withdraw</AdminButton>
        </>
      }
    >
      <form id="admin-withdraw-form" onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="admin-label">Amount (UGX)</span>
          <input className="admin-input" inputMode="numeric" placeholder="50,000" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d,.\s]/g, ''))} />
        </label>
        <label className="block">
          <span className="admin-label">Mobile money number</span>
          <input className="admin-input" type="tel" placeholder="+256 7XX XXX XXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        {error ? <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-100">{error}</p> : null}
      </form>
    </AdminModal>
  );
}

/** Shown instead of empty charts before any money has moved. */
function MoneyFlowExplainer() {
  const steps = [
    { icon: WalletIcon, title: 'Student tops up', text: 'Mobile money lands in the student’s wallet.' },
    { icon: Receipt, title: 'Booking holds the fee', text: 'The session fee moves into escrow when a tutor is booked.' },
    { icon: Banknote, title: 'Completion pays out', text: 'The tutor is paid and the platform keeps its fee. Cancellation penalties are shared.' },
  ];
  return (
    <section className="admin-card flex flex-col p-5 sm:col-span-2 xl:col-span-3" aria-labelledby="money-flow-title">
      <h3 id="money-flow-title" className="font-semibold tracking-tight text-slate-900">No money has moved yet</h3>
      <p className="mt-0.5 text-xs text-slate-500">Revenue charts and the platform ledger appear after the first completed session. This is how it will flow:</p>
      <ol className="mt-4 grid flex-1 gap-3 sm:grid-cols-3">
        {steps.map((step, i) => {
          const Icon = step.icon;
          return (
            <li key={step.title} className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-4">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-white text-[#2563eb] ring-1 ring-slate-200">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold tabular-nums text-slate-400">Step {i + 1}</span>
              </div>
              <p className="mt-2 text-sm font-medium text-slate-900">{step.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{step.text}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
