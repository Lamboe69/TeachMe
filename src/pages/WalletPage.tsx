import { useMemo, useState } from 'react';
import {
  ArrowDownLeft, ArrowDownToLine, ArrowUpRight, Banknote, Check, CheckCircle2, Clock, Download,
  Info, Lock, Plus, Receipt, RotateCcw, Search, Shield, ShieldAlert, Smartphone, Sparkles,
  Scale, TrendingDown, TrendingUp, Wallet as WalletIcon,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { cn } from '@/utils/cn';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services, isDemoMode } from '@/services';
import { PLATFORM_FEE_PERCENT } from '@/app/config';
import { toAppError } from '@/utils/apiError';
import { formatRelative, formatUGX } from '@/utils/format';
import { checkMobileMoneyPhone, parseUgxAmount } from '@/utils/mobileMoney';
import type { MobileMoneyNetwork, WalletTransaction } from '@/types';

type Mode = 'topup' | 'withdraw' | null;
const QUICK_AMOUNTS = [10000, 20000, 50000, 100000];

type Tint = 'cobalt' | 'volt' | 'emerald' | 'amber' | 'rose' | 'violet';

const TXN_META: Record<WalletTransaction['type'], { label: string; icon: typeof ArrowDownLeft; positive: boolean; tint: Tint }> = {
  TOP_UP:                    { label: 'Wallet top-up',            icon: ArrowDownLeft,   positive: true,  tint: 'cobalt'  },
  WITHDRAWAL:                { label: 'Withdrawal',               icon: ArrowUpRight,    positive: false, tint: 'violet'  },
  SESSION_PAYMENT:           { label: 'Session payment',          icon: Clock,           positive: false, tint: 'amber'   },
  SESSION_EARNING:           { label: 'Session earnings',         icon: Banknote,        positive: true,  tint: 'volt'    },
  REFUND:                    { label: 'Refund',                   icon: RotateCcw,       positive: true,  tint: 'emerald' },
  CANCELLATION_PENALTY:      { label: 'Cancellation penalty',     icon: ShieldAlert,     positive: false, tint: 'rose'    },
  CANCELLATION_COMPENSATION: { label: 'Cancellation compensation',icon: ArrowDownToLine, positive: true,  tint: 'emerald' },
  PENALTY_DEBT:              { label: 'Penalty debt',             icon: ShieldAlert,     positive: false, tint: 'rose'    },
  PLATFORM_FEE:              { label: 'Platform fee',             icon: Banknote,        positive: true,  tint: 'volt'    },
  ADJUSTMENT:                { label: 'Account adjustment',       icon: Scale,           positive: true,  tint: 'cobalt'  },
};

/** Splits "UGX 54,000" into a small currency prefix and the figure. */
function splitMoney(formatted: string): [string, string] {
  const space = formatted.indexOf(' ');
  if (space === -1) return ['', formatted];
  return [formatted.slice(0, space), formatted.slice(space + 1)];
}

function formatTxnDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function txnTime(value: string | null): number {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

const TXN_TABS: Array<{ id: 'ALL' | WalletTransaction['type']; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'TOP_UP', label: 'Top-ups' },
  { id: 'SESSION_PAYMENT', label: 'Payments' },
  { id: 'REFUND', label: 'Refunds' },
  { id: 'SESSION_EARNING', label: 'Earnings' },
  { id: 'WITHDRAWAL', label: 'Withdrawals' },
  { id: 'CANCELLATION_PENALTY', label: 'Penalties' },
];

export function WalletPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isTutor = user?.role === 'TUTOR';

  const state = useAsyncData(
    () => Promise.all([services.wallet.getWallet(), services.wallet.listTransactions()]),
    [],
  );
  const wallet = state.data?.[0] ?? null;
  const transactions = useMemo(() => state.data?.[1] ?? [], [state.data]);

  const [mode, setMode] = useState<Mode>(null);
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [network, setNetwork] = useState<MobileMoneyNetwork>('MTN');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [reference, setReference] = useState('');

  const totalIn  = useMemo(() => transactions.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0), [transactions]);
  const totalOut = useMemo(() => transactions.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0), [transactions]);

  const [txnTab, setTxnTab] = useState<'ALL' | WalletTransaction['type']>('ALL');
  const [txnSearch, setTxnSearch] = useState('');
  const [txnSort, setTxnSort] = useState('newest');

  const txnCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: transactions.length };
    transactions.forEach((t) => { counts[t.type] = (counts[t.type] ?? 0) + 1; });
    return counts;
  }, [transactions]);

  const visibleTxns = useMemo(() => {
    const byType = txnTab === 'ALL' ? transactions : transactions.filter((t) => t.type === txnTab);
    const needle = txnSearch.trim().toLowerCase();
    const searched = needle
      ? byType.filter((t) => `${TXN_META[t.type]?.label ?? ''} ${t.description} ${t.reference ?? ''}`.toLowerCase().includes(needle))
      : byType;
    return [...searched].sort((a, b) => (txnSort === 'oldest'
      ? txnTime(a.createdAt) - txnTime(b.createdAt)
      : txnTime(b.createdAt) - txnTime(a.createdAt)));
  }, [transactions, txnTab, txnSearch, txnSort]);

  function exportStatement() {
    const header = ['Date', 'Type', 'Description', 'Reference', 'Amount (UGX)', 'Balance after (UGX)'];
    const rows = transactions.map((t) => [
      t.createdAt ?? '',
      TXN_META[t.type]?.label ?? t.type,
      t.description,
      t.reference ?? '',
      String(t.amount),
      String(t.balanceAfter),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tutorug-statement.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function newReference(): string {
    const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    return `MM-${random}`;
  }
  function openModal(next: Exclude<Mode, null>) {
    setMode(next); setAmount(''); setPhone(user?.phone ?? ''); setNetwork('MTN');
    setFormError(null); setReference(newReference());
  }
  function closeModal() { if (submitting) return; setMode(null); }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const numeric = parseUgxAmount(amount);
    if (numeric === null) { setFormError('Enter a whole amount in UGX, e.g. 50,000 (no decimals).'); return; }
    if (numeric < 1000) { setFormError('Enter an amount of at least UGX 1,000.'); return; }
    if (mode === 'withdraw' && wallet && numeric > wallet.availableBalance) { setFormError('You cannot withdraw more than your available balance.'); return; }
    const phoneCheck = checkMobileMoneyPhone(phone, network);
    if (!phoneCheck.ok) { setFormError(phoneCheck.error); return; }
    setSubmitting(true);
    try {
      const payload = { amount: numeric, phone: phoneCheck.phone, network, reference };
      if (mode === 'topup') {
        await services.wallet.topUp(payload);
        toast.success('Wallet topped up', `${formatUGX(numeric)} added via ${network === 'AIRTEL' ? 'Airtel Money' : 'MTN MoMo'}.`);
      } else {
        await services.wallet.withdraw(payload);
        toast.success('Withdrawal sent', `${formatUGX(numeric)} is on its way to your mobile money.`);
      }
      setMode(null); state.reload();
    } catch (error) {
      const appError = toAppError(error);
      setFormError(appError.message);
      toast.error('Something went wrong', appError.message);
    } finally { setSubmitting(false); }
  }

  const [balanceCurrency, balanceFigure] = splitMoney(state.loading ? 'UGX —' : formatUGX(wallet?.availableBalance ?? 0));
  const holderName = user?.fullName ?? (isTutor ? 'TutorUG tutor' : 'TutorUG student');

  // Group the visible list by calendar day, keeping the chosen sort order.
  const txnGroups: Array<{ label: string; items: WalletTransaction[] }> = [];
  for (const txn of visibleTxns) {
    const label = formatTxnDate(txn.createdAt);
    const last = txnGroups[txnGroups.length - 1];
    if (last && last.label === label) last.items.push(txn);
    else txnGroups.push({ label, items: [txn] });
  }

  const protections = [
    {
      icon: Lock,
      tint: 'cobalt' as Tint,
      title: isTutor ? 'Earnings held safely' : 'Escrow on every booking',
      text: isTutor ? 'Earnings are held until you mark a session complete, then land in your wallet.' : 'Your payment is held in escrow — the tutor is only paid after the session.',
    },
    {
      icon: isTutor ? Smartphone : RotateCcw,
      tint: 'volt' as Tint,
      title: isTutor ? 'Withdraw anytime' : 'Instant refunds',
      text: isTutor ? `Withdraw anytime to MTN MoMo or Airtel Money. A ${PLATFORM_FEE_PERCENT}% service fee is already deducted.` : 'Changed your mind? Cancel before the session and the fee returns to your wallet instantly.',
    },
    {
      icon: isTutor ? Sparkles : Smartphone,
      tint: 'emerald' as Tint,
      title: isTutor ? 'One wallet for both' : 'Cash out to MoMo',
      text: isTutor ? 'You can also learn from other tutors — top up and book using this same wallet.' : 'Withdraw your available balance back to MTN MoMo or Airtel Money at any time.',
    },
  ];

  const parsedAmount = parseUgxAmount(amount);

  return (
    <AppShell title="Wallet">
      <PageHeader
        eyebrow="Mobile Money"
        title="My wallet"
        icon={WalletIcon}
        description={isTutor ? 'Receive session earnings and withdraw to your mobile money.' : 'Top up once, then pay for sessions instantly from your balance.'}
      />

      {state.error ? (
        <div className="glass mt-8 flex flex-col items-start gap-4 border-rose-400/30 p-6 sm:flex-row sm:items-center">
          <span className="icon-tile icon-tile-rose"><ShieldAlert className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-white">We could not load your wallet</p>
            <p className="mt-1 text-sm text-white/60">{state.error.message}</p>
          </div>
          <Button onClick={state.reload} leftIcon={RotateCcw}>Try again</Button>
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Balance card — the focal point of the page */}
            <section aria-label="Wallet balance" className="hero-panel min-w-0 p-6 sm:p-8 lg:col-span-2">
              <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/10" aria-hidden="true" />
              <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full border border-white/10" aria-hidden="true" />

              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/20 bg-white/10 text-volt-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
                    <WalletIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white/80">Available balance</p>
                    <p className="text-xs text-white/60">TutorUG wallet · UGX</p>
                  </div>
                </div>
                {/* Card chip detail */}
                <span aria-hidden="true" className="relative hidden h-10 w-14 overflow-hidden rounded-lg bg-gradient-to-br from-volt-300 via-volt-400 to-[#9cc21a] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_6px_16px_-6px_rgba(212,255,36,0.6)] sm:block">
                  <span className="absolute inset-x-0 top-1/2 h-px bg-night-950/25" />
                  <span className="absolute inset-y-0 left-1/3 w-px bg-night-950/25" />
                  <span className="absolute inset-y-0 left-2/3 w-px bg-night-950/25" />
                  <span className="absolute left-1/2 top-1/2 h-4 w-5 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-night-950/25" />
                </span>
              </div>

              <p className="num mt-7 flex flex-wrap items-baseline gap-x-3 font-display font-extrabold tracking-tight text-white">
                <span className="text-xl text-white/70 sm:text-2xl">{balanceCurrency}</span>
                <span className="break-all text-5xl leading-none sm:text-7xl">{balanceFigure}</span>
              </p>
              <p className="mt-3 max-w-md text-sm text-white/75">
                {isTutor ? 'Withdraw your earnings, or top up to book sessions.' : 'Use this balance to pay for tutoring sessions.'}
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Button size="lg" leftIcon={Plus} onClick={() => openModal('topup')}>
                  Top up
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  leftIcon={ArrowUpRight}
                  onClick={() => openModal('withdraw')}
                  className="border-white/30 bg-white/10 text-white hover:border-white/50 hover:bg-white/15"
                >
                  Withdraw
                </Button>
              </div>

              <div className="mt-8 grid grid-cols-2 gap-4 border-t border-white/15 pt-5 sm:grid-cols-3">
                <div className="col-span-2 min-w-0 sm:col-span-1">
                  <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-white/60">Account holder</p>
                  <p className="mt-1 truncate font-display text-base font-bold uppercase tracking-wider text-white">{holderName}</p>
                </div>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-white/60">
                    <TrendingUp className="h-3.5 w-3.5 text-volt-400" aria-hidden="true" /> Money in
                  </p>
                  <p className="num mt-1 truncate font-display text-base font-bold text-volt-400">+{formatUGX(totalIn)}</p>
                </div>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-white/60">
                    <TrendingDown className="h-3.5 w-3.5 text-white/80" aria-hidden="true" /> Money out
                  </p>
                  <p className="num mt-1 truncate font-display text-base font-bold text-white">−{formatUGX(totalOut)}</p>
                </div>
              </div>
            </section>

            {/* Side column */}
            <div className="flex min-w-0 flex-col gap-6">
              <div className="glass p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-white/60">{isTutor ? 'Pending earnings' : 'Held in escrow'}</p>
                    <p className="num mt-2 font-display text-3xl font-bold tracking-tight text-white">
                      {state.loading ? 'UGX —' : formatUGX(wallet?.escrowBalance ?? 0)}
                    </p>
                  </div>
                  <span className="icon-tile icon-tile-amber h-10 w-10 rounded-xl"><Clock className="h-5 w-5" aria-hidden="true" /></span>
                </div>
                <p className="mt-2 text-xs text-white/55">
                  {isTutor ? `Released after each session, less the ${PLATFORM_FEE_PERCENT}% TutorUG fee.` : 'Returned if a session is cancelled or declined.'}
                </p>
              </div>

              {(wallet?.debtBalance ?? 0) > 0 && (
                <div className="glass border-rose-400/30 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-rose-300">Outstanding debt</p>
                      <p className="num mt-2 font-display text-3xl font-bold tracking-tight text-white">{formatUGX(wallet!.debtBalance)}</p>
                    </div>
                    <span className="icon-tile icon-tile-rose h-10 w-10 rounded-xl"><ShieldAlert className="h-5 w-5" aria-hidden="true" /></span>
                  </div>
                  <p className="mt-2 text-xs text-rose-200/80">
                    Cancellation penalty debt — deducted automatically from your next earning.
                  </p>
                </div>
              )}

              <div className="glass flex-1 p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-white/60">Mobile money</p>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Supported
                  </span>
                </div>
                <ul className="mt-4 space-y-3">
                  {[
                    { label: 'MTN MoMo', sub: 'Top up & withdraw', tint: 'amber' as Tint },
                    { label: 'Airtel Money', sub: 'Top up & withdraw', tint: 'rose' as Tint },
                  ].map(({ label, sub, tint }) => (
                    <li key={label} className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                      <span className={cn('icon-tile h-10 w-10 rounded-xl', `icon-tile-${tint}`)}>
                        <Smartphone className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white">{label}</p>
                        <p className="text-xs text-white/55">{sub}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 flex items-start gap-1.5 text-xs text-white/50">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  No card needed. Standard mobile money charges may apply.
                </p>
              </div>
            </div>
          </div>

          {/* Protection strip */}
          <section aria-labelledby="wallet-protection" className="glass overflow-hidden p-6 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="icon-tile icon-tile-volt h-10 w-10 rounded-xl"><Shield className="h-5 w-5" aria-hidden="true" /></span>
              <h2 id="wallet-protection" className="font-display text-lg font-bold text-white sm:text-xl">How TutorUG protects your money</h2>
            </div>
            <ul className="mt-5 grid gap-4 md:grid-cols-3">
              {protections.map(({ icon: Icon, tint, title, text }) => (
                <li key={title} className="flex gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                  <span className={cn('icon-tile h-9 w-9 rounded-xl', `icon-tile-${tint}`)}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-white/60">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Transactions */}
          <section aria-labelledby="wallet-transactions">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Activity</p>
                <h2 id="wallet-transactions" className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white">Transactions</h2>
                <p aria-live="polite" className="mt-1 text-sm text-white/55">
                  {visibleTxns.length} of {transactions.length} shown
                </p>
              </div>
              {transactions.length > 0 && (
                <Button variant="outline" leftIcon={Download} onClick={exportStatement}>
                  Download statement
                </Button>
              )}
            </div>

            {transactions.length > 0 && (
              <div className="glass mb-5 space-y-4 p-4">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" aria-hidden="true" />
                    <input
                      type="search"
                      value={txnSearch}
                      onChange={(e) => setTxnSearch(e.target.value)}
                      placeholder="Search transactions…"
                      aria-label="Search transactions"
                      className="field-dark h-11 pl-10"
                    />
                  </div>
                  <select
                    aria-label="Sort transactions"
                    value={txnSort}
                    onChange={(e) => setTxnSort(e.target.value)}
                    className="field-dark h-11 py-0 font-semibold sm:w-44"
                    style={{ colorScheme: 'dark' }}
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                  </select>
                </div>

                <div role="tablist" aria-label="Filter transactions by type" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 sm:flex-wrap">
                  {TXN_TABS.map((tab) => {
                    const count = txnCounts[tab.id] ?? 0;
                    const selected = txnTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setTxnTab(tab.id)}
                        disabled={count === 0 && tab.id !== 'ALL'}
                        className={cn(
                          'chip shrink-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-white/10 disabled:hover:bg-white/[0.04] disabled:hover:text-white/70',
                          selected && 'chip-active',
                        )}
                      >
                        {tab.label}
                        <span className={cn('num rounded-full px-1.5 text-xs', selected ? 'bg-night-950/15' : 'bg-white/10 text-white/60')}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {state.loading ? (
              <div className="glass space-y-1 p-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center gap-4 p-3">
                    <div className="shimmer h-11 w-11 rounded-xl" />
                    <div className="flex-1 space-y-2">
                      <div className="shimmer h-3.5 w-1/3 rounded" />
                      <div className="shimmer h-3 w-1/2 rounded" />
                    </div>
                    <div className="shimmer h-4 w-24 rounded" />
                  </div>
                ))}
              </div>
            ) : transactions.length === 0 ? (
              <div className="glass flex flex-col items-center px-6 py-14 text-center">
                <span className="icon-tile icon-tile-cobalt h-14 w-14 rounded-2xl"><Receipt className="h-6 w-6" aria-hidden="true" /></span>
                <p className="mt-4 font-display text-lg font-bold text-white">No transactions yet</p>
                <p className="mt-1 max-w-sm text-sm text-white/60">
                  {isTutor ? 'Complete sessions to earn. Transactions will appear here.' : 'Top up your wallet to start booking sessions.'}
                </p>
              </div>
            ) : visibleTxns.length === 0 ? (
              <div className="glass flex flex-col items-center px-6 py-14 text-center">
                <span className="icon-tile icon-tile-cobalt h-14 w-14 rounded-2xl"><Search className="h-6 w-6" aria-hidden="true" /></span>
                <p className="mt-4 font-display text-lg font-bold text-white">No matching transactions</p>
                <p className="mt-1 text-sm text-white/60">Try a different search term or filter.</p>
                <Button variant="outline" className="mt-5" onClick={() => { setTxnSearch(''); setTxnTab('ALL'); }}>
                  Show all transactions
                </Button>
              </div>
            ) : (
              <div className="glass overflow-hidden">
                {txnGroups.map((group, groupIdx) => (
                  <div key={`${group.label}-${groupIdx}`}>
                    <p className={cn('bg-white/[0.025] px-5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-white/55', groupIdx > 0 && 'border-t border-white/[0.06]')}>
                      {group.label}
                    </p>
                    <ul>
                      {group.items.map((txn) => {
                        const meta = TXN_META[txn.type] ?? TXN_META.TOP_UP;
                        const Icon = meta.icon;
                        const positive = txn.amount > 0;
                        const relative = formatRelative(txn.createdAt);
                        return (
                          <li key={txn.id} className="flex items-center gap-3 border-t border-white/[0.05] px-4 py-4 transition-colors first:border-t-0 sm:gap-4 sm:px-5 hover:bg-white/[0.03]">
                            <span className={cn('icon-tile h-11 w-11 rounded-xl', `icon-tile-${meta.tint}`)}>
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-white">{meta.label}</p>
                              <p className="truncate text-xs text-white/60">{txn.description}</p>
                              <p className="mt-0.5 truncate text-xs text-white/50">
                                {[relative, txn.reference].filter(Boolean).join(' · ') || formatTxnDate(txn.createdAt)}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className={cn('num font-display text-sm font-bold sm:text-base', positive ? 'text-volt-400' : 'text-white')}>
                                {positive ? '+' : '−'}{formatUGX(Math.abs(txn.amount))}
                              </p>
                              <p className="num text-xs text-white/50"><span className="sr-only">Balance after: </span><span aria-hidden="true">Bal. </span>{formatUGX(txn.balanceAfter)}</p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal */}
      <Dialog
        open={mode !== null}
        onClose={closeModal}
        title={mode === 'topup' ? 'Top up your wallet' : 'Withdraw to mobile money'}
        description={mode === 'topup' ? 'Add money from MTN MoMo or Airtel Money to pay for sessions.' : 'Send your available balance back to your mobile money account.'}
        footer={
          <div className="flex gap-3">
            <Button variant="outline" size="lg" className="flex-1" onClick={closeModal} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="wallet-form" size="lg" className="flex-1" disabled={submitting} leftIcon={mode === 'topup' ? Plus : ArrowUpRight}>
              {submitting ? (mode === 'topup' ? 'Adding…' : 'Sending…') : (mode === 'topup' ? 'Add money' : 'Withdraw')}
            </Button>
          </div>
        }
      >
        <form id="wallet-form" onSubmit={handleSubmit} className="space-y-6">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label htmlFor="wallet-amount" className="text-sm font-semibold text-white/85">Amount (UGX)</label>
              {mode === 'withdraw' && wallet && (
                <span className="num text-xs text-white/55">Available: {formatUGX(wallet.availableBalance)}</span>
              )}
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-display text-sm font-bold text-white/50" aria-hidden="true">UGX</span>
              <input
                id="wallet-amount"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="10,000"
                className="field-dark num h-16 pl-16 font-display text-3xl font-bold"
                autoFocus
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_AMOUNTS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={parsedAmount === value}
                  onClick={() => setAmount(String(value))}
                  className="chip num min-h-9 text-xs"
                >
                  {formatUGX(value)}
                </button>
              ))}
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 block text-sm font-semibold text-white/85">Mobile money network</legend>
            <div className="grid grid-cols-2 gap-3">
              {(['MTN', 'AIRTEL'] as const).map((option) => {
                const isMtn = option === 'MTN';
                const selected = network === option;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setNetwork(option)}
                    className={cn(
                      'relative flex min-h-14 items-center gap-2.5 rounded-2xl border px-3 py-3 text-left text-sm font-bold transition',
                      selected
                        ? isMtn
                          ? 'border-amber-300/70 bg-amber-300/10 text-white shadow-[0_10px_30px_-16px_rgba(251,191,36,0.8)]'
                          : 'border-rose-300/70 bg-rose-400/10 text-white shadow-[0_10px_30px_-16px_rgba(251,113,133,0.8)]'
                        : 'border-white/10 bg-white/[0.03] text-white/65 hover:border-white/25 hover:text-white',
                    )}
                  >
                    <span className={cn('icon-tile h-9 w-9 rounded-xl', isMtn ? 'icon-tile-amber' : 'icon-tile-rose')}>
                      <Smartphone className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 whitespace-nowrap">{isMtn ? 'MTN MoMo' : 'Airtel Money'}</span>
                    {selected ? (
                      <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-volt-400 text-night-950 shadow-[0_4px_12px_-4px_rgba(212,255,36,0.9)]">
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="wallet-phone" className="mb-2 block text-sm font-semibold text-white/85">Mobile money number</label>
            <input id="wallet-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+256 7XX XXX XXX" className="field-dark h-12" />
            <p className="mt-1.5 text-xs text-white/55">
              {mode === 'topup' ? 'You will get a prompt on this number to approve the payment.' : 'Funds are sent to this mobile money number.'}
            </p>
          </div>

          {formError && (
            <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {formError}
            </div>
          )}

          <div className="flex items-start gap-2 rounded-2xl border border-volt-400/20 bg-volt-400/[0.06] p-3.5 text-xs text-volt-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p>
              {isDemoMode
                ? `Demo mode: the ${mode === 'topup' ? 'top-up' : 'withdrawal'} is simulated instantly. No real money moves.`
                : `Your mobile-money provider will confirm this ${mode === 'topup' ? 'top-up' : 'withdrawal'} before it is finalised.`}
            </p>
          </div>
        </form>
      </Dialog>
    </AppShell>
  );
}
