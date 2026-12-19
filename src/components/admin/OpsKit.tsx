import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BadgeCheck,
  Ban,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  Sparkles,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { cn } from '@/utils/cn';
import { toAppError } from '@/utils/apiError';
import type { AdminUser } from '@/services/admin.types';
import { AdminButton, AdminModal, AdminSkeleton } from './ui';
import { OPS_CARD, reasonError, useStableClose, type SortState } from './OpsLib';

// ── layout ────────────────────────────────────────────────────────────────────

export function OpsPanel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn(OPS_CARD, 'overflow-hidden', className)}>{children}</section>;
}

export function OpsPanelHeader({ title, hint, actions }: { title: string; hint?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-slate-200/70 px-5 py-4">
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold tracking-tight text-slate-900">{title}</h3>
        {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
      </div>
      {actions}
    </div>
  );
}

/** A compact KPI: label, big number, optional hint; clickable to apply a filter. */
export function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'slate',
  active,
  onClick,
  muted,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: 'blue' | 'violet' | 'green' | 'amber' | 'red' | 'slate' | 'orange';
  active?: boolean;
  onClick?: () => void;
  /** Render the value quietly. Defaults to true for zero / empty values. */
  muted?: boolean;
}) {
  const quiet = muted ?? isZeroValue(value);
  const tones = {
    blue: 'bg-blue-50 text-[#2563eb]',
    violet: 'bg-violet-50 text-[#7c3aed]',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-rose-50 text-rose-600',
    orange: 'bg-orange-50 text-orange-600',
    slate: 'bg-slate-100 text-slate-600',
  } as const;
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick, 'aria-pressed': !!active } : {})}
      className={cn(
        OPS_CARD,
        'flex items-start gap-3 p-4 text-left',
        onClick && 'transition hover:-translate-y-px hover:border-[#2563eb]/30',
        active && 'border-[#2563eb]/50 ring-2 ring-[#2563eb]/15',
      )}
    >
      <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', quiet ? tones.slate : tones[tone], quiet && 'opacity-70')}>
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium text-slate-500">{label}</span>
        <span className={cn('mt-0.5 block text-xl tracking-tight tabular-nums', quiet ? 'font-medium text-slate-400' : 'font-semibold text-slate-900')}>{value}</span>
        {hint ? <span className="mt-0.5 block truncate text-xs text-slate-500">{hint}</span> : null}
      </span>
    </Wrapper>
  );
}

/** "0", "UGX 0", "0%", "—" and friends: nothing to report yet. */
function isZeroValue(value: string): boolean {
  const v = value.trim();
  return v === '' || /^(UGX\s*)?(0(\.0+)?%?|—)$/.test(v);
}

export function KpiGrid({ children, cols = 5 }: { children: ReactNode; cols?: 4 | 5 | 6 }) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-3 sm:gap-4',
        cols === 4 && 'lg:grid-cols-4',
        cols === 5 && 'md:grid-cols-3 xl:grid-cols-5',
        cols === 6 && 'md:grid-cols-3 xl:grid-cols-6',
      )}
    >
      {children}
    </div>
  );
}

export function OpsSkeleton({ kpis = 5 }: { kpis?: number }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: kpis }, (_, i) => <AdminSkeleton key={i} className="h-[84px] rounded-2xl" />)}
      </div>
      <AdminSkeleton className="h-[480px] rounded-2xl" />
    </div>
  );
}

// ── toolbar controls ──────────────────────────────────────────────────────────

export function SearchField({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className="relative min-w-[12rem] flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        type="search"
        className="admin-input pl-9 pr-9"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: string; count?: number; icon?: LucideIcon }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="flex gap-1.5 overflow-x-auto" role="group" aria-label={label}>
      {options.map((o) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition',
              active
                ? 'border-[#2563eb] bg-[#2563eb] text-white shadow-[0_4px_12px_-6px_rgba(37,99,235,0.8)]'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            {o.label}
            {o.count !== undefined ? (
              <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', active ? 'bg-white/20' : 'bg-slate-100 text-slate-500')}>
                {o.count.toLocaleString('en-US')}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function ExportButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <AdminButton icon={Download} onClick={onClick} disabled={disabled}>
      <span className="hidden sm:inline">Export CSV</span>
      <span className="sm:hidden">CSV</span>
    </AdminButton>
  );
}

// ── tables ────────────────────────────────────────────────────────────────────

export const TH = 'sticky top-0 z-[1] whitespace-nowrap border-b border-slate-200 bg-slate-50/95 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 backdrop-blur first:pl-5 last:pr-5';
export const TD = 'px-4 py-3.5 align-middle first:pl-5 last:pr-5';

export function SortHeader<K extends string>({
  label,
  column,
  sort,
  onSort,
  align = 'left',
}: {
  label: string;
  column: K;
  sort: SortState<K>;
  onSort: (key: K) => void;
  align?: 'left' | 'right';
}) {
  const active = sort.key === column;
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th className={cn(TH, align === 'right' && 'text-right')} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider hover:text-slate-900 ${active ? 'text-slate-900' : ''}`}
      >
        {label}
        <Icon className={cn('h-3 w-3', !active && 'opacity-40')} aria-hidden="true" />
      </button>
    </th>
  );
}

/** Scroll container that keeps the header sticky. */
export function TableScroller({ children, minWidth = 860 }: { children: ReactNode; minWidth?: number }) {
  return (
    <div className="max-h-[min(72vh,960px)] overflow-auto">
      <table className="w-full border-separate border-spacing-0 text-sm" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

export const ROW = 'group cursor-pointer transition-colors hover:bg-blue-50/40 focus-visible:bg-blue-50/60 focus-visible:outline-none [&>td]:border-b [&>td]:border-slate-100';

export function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  onPage,
  noun,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
  noun: string;
}) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const pages = pageWindow(page, pageCount);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 px-5 py-3 text-xs text-slate-500">
      <p className="tabular-nums">
        Showing <span className="font-medium text-slate-900">{from.toLocaleString('en-US')}–{to.toLocaleString('en-US')}</span> of{' '}
        <span className="font-medium text-slate-900">{total.toLocaleString('en-US')}</span> {noun}
      </p>
      {pageCount > 1 ? (
        <nav className="flex items-center gap-1" aria-label="Pagination">
          <PageButton label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </PageButton>
          {pages.map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} className="px-1">…</span>
            ) : (
              <PageButton key={p} label={`Page ${p}`} current={p === page} onClick={() => onPage(p)}>
                {p}
              </PageButton>
            ),
          )}
          <PageButton label="Next page" disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </PageButton>
        </nav>
      ) : null}
    </div>
  );
}

function pageWindow(page: number, count: number): Array<number | null> {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const set = new Set([1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count));
  const sorted = [...set].sort((a, b) => a - b);
  const out: Array<number | null> = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

function PageButton({ children, label, current, disabled, onClick }: { children: ReactNode; label: string; current?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'grid h-8 min-w-8 place-items-center rounded-lg px-2 text-xs font-medium tabular-nums transition disabled:opacity-40',
        current ? 'bg-[#2563eb] text-white' : 'text-slate-600 hover:bg-slate-100',
      )}
    >
      {children}
    </button>
  );
}

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-blue-50 to-violet-50 text-[#2563eb] ring-1 ring-blue-100">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <p className="mt-3 font-semibold tracking-tight text-slate-900">{title}</p>
      {children ? <div className="mt-1 max-w-md text-sm text-slate-500">{children}</div> : null}
      {action ? <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

/** A button-styled link to another admin section, for empty-state actions. */
export function SectionLink({ to, icon: Icon, children, primary }: { to: string; icon?: LucideIcon; children: ReactNode; primary?: boolean }) {
  return (
    <Link
      to={`/admin?section=${to}`}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition',
        primary
          ? 'bg-gradient-to-b from-[#2f6ff0] to-[#2157d6] text-white shadow-[0_6px_16px_-8px_rgba(37,99,235,0.7)] hover:from-[#2a63dc] hover:to-[#1d4ec0]'
          : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50',
      )}
    >
      {Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : null}
      {children}
    </Link>
  );
}

// ── people ────────────────────────────────────────────────────────────────────

export function PersonCell({ name, email, src, size = 'sm', meta }: { name: string; email?: string | null; src?: string | null; size?: 'sm' | 'md'; meta?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={name} src={src} size={size} />
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 truncate font-medium text-slate-900">{name}{meta}</p>
        {email ? <p className="truncate text-xs text-slate-500">{email}</p> : null}
      </div>
    </div>
  );
}

const BADGE = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

export function SuspendedBadge() {
  return (
    <span className={cn(BADGE, 'bg-rose-50 text-rose-700 ring-rose-200')}>
      <Ban className="h-3 w-3" aria-hidden="true" />Suspended
    </span>
  );
}
export function ActiveBadge() {
  return (
    <span className={cn(BADGE, 'bg-emerald-50 text-emerald-700 ring-emerald-200')}>
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />Active
    </span>
  );
}
export function VerifiedBadge({ verified }: { verified: boolean }) {
  return verified ? (
    <span className={cn(BADGE, 'bg-blue-50 text-[#2563eb] ring-blue-200')}>
      <BadgeCheck className="h-3 w-3" aria-hidden="true" />Verified
    </span>
  ) : (
    <span className={cn(BADGE, 'bg-amber-50 text-amber-800 ring-amber-200')}>
      <BadgeCheck className="h-3 w-3" aria-hidden="true" />Unverified
    </span>
  );
}
export function FeaturedBadge() {
  return (
    <span className={cn(BADGE, 'bg-violet-50 text-[#7c3aed] ring-violet-200')}>
      <Sparkles className="h-3 w-3" aria-hidden="true" />Featured
    </span>
  );
}

/** Status badges for a user: Active/Suspended, plus Verified/Featured for tutors. */
export function UserBadges({ user, compact }: { user: AdminUser; compact?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {user.suspended ? <SuspendedBadge /> : <ActiveBadge />}
      {user.role === 'TUTOR' ? <VerifiedBadge verified={user.verified} /> : null}
      {user.role === 'TUTOR' && user.featured && !compact ? <FeaturedBadge /> : null}
    </div>
  );
}

export function Stars({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const cls = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn(cls, i <= Math.round(rating) ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200')} aria-hidden="true" />
      ))}
    </span>
  );
}

// ── confirm-with-reason modal ─────────────────────────────────────────────────

/**
 * Confirmation for a destructive or financial action. The reason is required
 * (3–500 chars). `onConfirm` may throw; its message is shown inline.
 */
export function ReasonModal({
  open,
  title,
  description,
  confirmLabel,
  variant = 'danger',
  reasonLabel = 'Reason',
  placeholder,
  reasonRequired = true,
  children,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  variant?: 'danger' | 'primary';
  reasonLabel?: string;
  placeholder?: string;
  reasonRequired?: boolean;
  children?: ReactNode;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  if (!open) return null;
  return (
    <ReasonModalBody
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      variant={variant}
      reasonLabel={reasonLabel}
      placeholder={placeholder}
      reasonRequired={reasonRequired}
      onClose={onClose}
      onConfirm={onConfirm}
    >
      {children}
    </ReasonModalBody>
  );
}

function ReasonModalBody({
  title,
  description,
  confirmLabel,
  variant,
  reasonLabel,
  placeholder,
  reasonRequired,
  children,
  onClose,
  onConfirm,
}: {
  title: string;
  description?: string;
  confirmLabel: string;
  variant: 'danger' | 'primary';
  reasonLabel: string;
  placeholder?: string;
  reasonRequired: boolean;
  children?: ReactNode;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const safeClose = useStableClose(onClose, submitting);
  const validation = reasonRequired ? reasonError(reason) : reason.length > 1000 ? 'Keep the note under 1000 characters.' : null;

  const submit = async () => {
    setTouched(true);
    if (validation) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
    } catch (err) {
      setError(toAppError(err).message);
      setSubmitting(false);
    }
  };

  return (
    <AdminModal
      open
      onClose={safeClose}
      title={title}
      description={description}
      footer={
        <>
          <AdminButton onClick={onClose} disabled={submitting}>Go back</AdminButton>
          <AdminButton variant={variant} loading={submitting} onClick={submit}>{confirmLabel}</AdminButton>
        </>
      }
    >
      {children}
      <label className={cn('block text-sm font-medium text-slate-900', children ? 'mt-4' : undefined)}>
        {reasonLabel} {reasonRequired ? <span className="text-rose-600" aria-hidden="true">*</span> : <span className="font-normal text-slate-500">(optional)</span>}
        <textarea
          className="admin-input mt-1.5 h-24 resize-y py-2"
          maxLength={reasonRequired ? 500 : 1000}
          placeholder={placeholder}
          value={reason}
          required={reasonRequired}
          aria-invalid={touched && !!validation}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <div className="mt-1 flex justify-between gap-3 text-xs">
        <span className="text-rose-600">{touched && validation ? validation : ''}</span>
        <span className="tabular-nums text-slate-400">{reason.length}/{reasonRequired ? 500 : 1000}</span>
      </div>
      {error ? <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
    </AdminModal>
  );
}
