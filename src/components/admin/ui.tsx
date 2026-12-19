/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import type { SessionStatus } from '@/types';
import type { AppError } from '@/utils/apiError';

// ── buttons ───────────────────────────────────────────────────────────────────

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

export function AdminButton({
  variant = 'secondary',
  icon: Icon,
  loading,
  size = 'md',
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  icon?: LucideIcon;
  loading?: boolean;
  size?: 'sm' | 'md';
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]/40 disabled:cursor-not-allowed disabled:opacity-60',
        size === 'sm' ? 'h-8 px-3 text-xs' : 'h-9 px-3.5 text-sm',
        variant === 'primary' &&
          'bg-gradient-to-b from-[#2f6ff0] to-[#2157d6] text-white shadow-[0_1px_0_rgba(255,255,255,0.25)_inset,0_6px_16px_-8px_rgba(37,99,235,0.7)] hover:from-[#2a63dc] hover:to-[#1d4ec0]',
        variant === 'secondary' &&
          'border border-slate-200 bg-white text-slate-800 shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:border-slate-300 hover:bg-slate-50',
        variant === 'danger' &&
          'bg-gradient-to-b from-[#e5484d] to-[#cc2f35] text-white shadow-[0_6px_16px_-8px_rgba(220,38,38,0.7)] hover:from-[#d93f44] hover:to-[#b9292e]',
        variant === 'ghost' && 'text-slate-700 hover:bg-slate-100',
        className,
      )}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon className="h-4 w-4" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
}

// ── delta badge ───────────────────────────────────────────────────────────────

export function DeltaBadge({
  value,
  period,
  upIsGood = true,
}: {
  value: number;
  period?: string;
  upIsGood?: boolean;
}) {
  const good = (value >= 0) === upIsGood;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular-nums',
          good ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700',
        )}
      >
        {value >= 0 ? (
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        ) : (
          <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
        )}
        <span className="sr-only">{value >= 0 ? 'Up' : 'Down'}</span>
        {Math.abs(value).toFixed(0)}%
      </span>
      {period ? <span className="text-slate-500">vs {period}</span> : null}
    </span>
  );
}

// ── stat tile ─────────────────────────────────────────────────────────────────

const ICON_TONES = {
  blue: 'bg-blue-50 text-[#2563eb] ring-blue-100',
  violet: 'bg-violet-50 text-violet-600 ring-violet-100',
  emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  amber: 'bg-amber-50 text-amber-600 ring-amber-100',
  rose: 'bg-rose-50 text-rose-600 ring-rose-100',
  slate: 'bg-slate-100 text-slate-600 ring-slate-200',
} as const;

export type IconTone = keyof typeof ICON_TONES;

export function IconBadge({ icon: Icon, tone = 'blue', className }: { icon: LucideIcon; tone?: IconTone; className?: string }) {
  return (
    <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1', ICON_TONES[tone], className)}>
      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
    </span>
  );
}

export function StatTile({
  label,
  value,
  hint,
  delta,
  upIsGood = true,
  trend,
  icon: Icon,
  tone,
  iconTone,
  onClick,
}: {
  label: string;
  value: string;
  hint?: string;
  /** Signed percent change vs the named previous period. */
  delta?: { value: number; period: string } | null;
  upIsGood?: boolean;
  trend?: ReactNode;
  icon?: LucideIcon;
  tone?: 'warning';
  /** Colour of the icon chip. */
  iconTone?: IconTone;
  onClick?: () => void;
}) {
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cn(
        'admin-card group relative flex flex-col overflow-hidden p-4 text-left sm:p-5',
        onClick && 'transition hover:-translate-y-0.5 hover:border-[#2563eb]/30 hover:shadow-[0_12px_32px_-16px_rgba(37,99,235,0.35)]',
        tone === 'warning' && 'border-amber-200 bg-gradient-to-br from-amber-50 to-white',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-slate-500">{label}</p>
        {Icon ? <IconBadge icon={Icon} tone={tone === 'warning' ? 'amber' : (iconTone ?? 'blue')} /> : null}
      </div>
      <p
        className={cn(
          'mt-1 text-[26px] leading-tight tracking-tight tabular-nums',
          /^(UGX\s*)?(0(\.0+)?%?|—)$/.test(value.trim()) ? 'font-medium text-slate-400' : 'font-semibold text-slate-900',
        )}
      >
        {value}
      </p>
      <div className="mt-1.5 flex min-h-[1.25rem] items-center gap-2 text-xs">
        {delta ? (
          <DeltaBadge value={delta.value} period={delta.period} upIsGood={upIsGood} />
        ) : hint ? (
          <span className="text-slate-500">{hint}</span>
        ) : null}
      </div>
      {delta && hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
      {trend ? <div className="mt-3">{trend}</div> : null}
    </Wrapper>
  );
}

/** Alias with a friendlier name for new code. */
export const KpiCard = StatTile;

// ── session status pill (icon + label, never colour alone) ────────────────────

const STATUS_STYLE: Record<SessionStatus, { label: string; icon: LucideIcon; className: string }> = {
  REQUESTED: { label: 'Awaiting tutor', icon: Clock, className: 'bg-slate-100 text-slate-700 ring-slate-200' },
  ACCEPTED: { label: 'Confirmed', icon: CheckCircle2, className: 'bg-blue-50 text-blue-700 ring-blue-200' },
  COMPLETED: { label: 'Completed', icon: CheckCircle2, className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  CANCELLED: { label: 'Cancelled', icon: XCircle, className: 'bg-rose-50 text-rose-700 ring-rose-200' },
  REJECTED: { label: 'Declined', icon: XCircle, className: 'bg-rose-50 text-rose-700 ring-rose-200' },
  DISPUTED: { label: 'Under review', icon: AlertTriangle, className: 'bg-amber-50 text-amber-800 ring-amber-200' },
  UNKNOWN: { label: 'Unknown', icon: Clock, className: 'bg-slate-100 text-slate-700 ring-slate-200' },
};

export function StatusPill({ status }: { status: SessionStatus }) {
  const meta = STATUS_STYLE[status] ?? STATUS_STYLE.UNKNOWN;
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        meta.className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function RolePill({ role }: { role: string }) {
  return (
    <span
      className={cn(
        'inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        role === 'TUTOR'
          ? 'bg-orange-50 text-orange-800 ring-orange-200'
          : role === 'ADMIN'
            ? 'bg-violet-50 text-violet-700 ring-violet-200'
            : 'bg-blue-50 text-blue-700 ring-blue-200',
      )}
    >
      {role === 'TUTOR' ? 'Tutor' : role === 'STUDENT' ? 'Student' : role === 'ADMIN' ? 'Admin' : role}
    </span>
  );
}

/** Generic pill: always pass an icon or a label that carries meaning on its own. */
export function Pill({
  tone = 'slate',
  icon: Icon,
  children,
  className,
}: {
  tone?: IconTone;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  const tones: Record<IconTone, string> = {
    blue: 'bg-blue-50 text-blue-700 ring-blue-200',
    violet: 'bg-violet-50 text-violet-700 ring-violet-200',
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    amber: 'bg-amber-50 text-amber-800 ring-amber-200',
    rose: 'bg-rose-50 text-rose-700 ring-rose-200',
    slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        tones[tone],
        className,
      )}
    >
      {Icon ? <Icon className="h-3 w-3" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

// ── loading / error / empty ───────────────────────────────────────────────────

export function AdminSkeleton({ className }: { className?: string }) {
  return <div className={cn('admin-shimmer rounded-2xl', className)} />;
}

export function AdminError({ error, onRetry, title }: { error: AppError | null; onRetry: () => void; title: string }) {
  return (
    <div role="alert" className="admin-card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 ring-1 ring-rose-100">
        <AlertTriangle className="h-6 w-6 text-rose-600" aria-hidden="true" />
      </span>
      <div>
        <p className="font-semibold text-slate-900">{title}</p>
        <p className="mt-1 max-w-md text-sm text-slate-500">
          {error?.isNetworkError ? 'Check that the API is running and try again.' : error?.message || 'Something went wrong.'}
        </p>
      </div>
      <AdminButton icon={RefreshCw} onClick={onRetry}>
        Try again
      </AdminButton>
    </div>
  );
}

export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="px-5 py-12 text-center text-sm text-slate-500">{children}</p>;
}

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-50 ring-1 ring-slate-200">
        <Icon className="h-5 w-5 text-slate-400" aria-hidden="true" />
      </span>
      <p className="mt-3 font-semibold text-slate-900">{title}</p>
      {children ? <p className="mt-1 max-w-sm text-sm text-slate-500">{children}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

// ── modal ─────────────────────────────────────────────────────────────────────

export function AdminModal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  icon: Icon,
  tone = 'blue',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  icon?: LucideIcon;
  tone?: IconTone;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current
      ?.querySelector<HTMLElement>('input:not([type=hidden]), textarea, select, button:not([data-modal-close])')
      ?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        className="admin-fade-in absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-modal-title"
        className="admin-pop-in relative max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200/70 bg-white p-6 text-slate-900 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.35)]"
      >
        <button
          type="button"
          data-modal-close
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="flex items-start gap-3 pr-8">
          {Icon ? <IconBadge icon={Icon} tone={tone} className="h-10 w-10" /> : null}
          <div>
            <h2 id="admin-modal-title" className="text-lg font-semibold tracking-tight">
              {title}
            </h2>
            {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
          </div>
        </div>
        <div className="mt-5">{children}</div>
        {footer ? <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}

// ── page furniture ────────────────────────────────────────────────────────────

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/70 p-4">{children}</div>;
}

/** Title row at the top of a section, with optional actions on the right. */
export function AdminPageIntro({
  title,
  description,
  icon,
  actions,
  tone = 'blue',
}: {
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  actions?: ReactNode;
  tone?: IconTone;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        {icon ? <IconBadge icon={icon} tone={tone} className="h-11 w-11 rounded-2xl" /> : null}
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** White card with an optional header row. */
export function AdminCard({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn('admin-card overflow-hidden', className)}>
      {title || actions ? (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            {title ? <h3 className="font-semibold tracking-tight text-slate-900">{title}</h3> : null}
            {description ? <p className="mt-0.5 text-xs text-slate-500">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn('p-5', bodyClassName)}>{children}</div>
    </section>
  );
}

/** Pill-shaped radio group. */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string; icon?: LucideIcon }>;
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex rounded-xl bg-slate-100 p-1', className)}>
      {options.map((o) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition',
              active ? 'bg-white text-slate-900 shadow-[0_1px_3px_rgba(16,24,40,0.12)]' : 'text-slate-500 hover:text-slate-800',
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Toggleable filter chips with optional counts. */
export function FilterChips<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string; count?: number }>;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition',
              active
                ? 'border-[#2563eb] bg-[#2563eb] text-white shadow-[0_4px_12px_-6px_rgba(37,99,235,0.8)]'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
            )}
          >
            {o.label}
            {o.count !== undefined ? (
              <span
                className={cn(
                  'rounded-full px-1.5 text-[11px] tabular-nums',
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500',
                )}
              >
                {o.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

// ── toasts ────────────────────────────────────────────────────────────────────

type ToastTone = 'success' | 'error';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

const ToastContext = createContext<{ toast: (message: string, tone?: ToastTone) => void } | null>(null);

export function AdminToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = nextId.current++;
      setItems((list) => [...list.slice(-3), { id, message, tone }]);
      window.setTimeout(() => dismiss(id), 4500);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-6 sm:items-end"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className="admin-pop-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-slate-200/80 bg-white/95 p-3.5 pr-2 text-sm text-slate-800 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.3)] backdrop-blur"
          >
            {t.tone === 'error' ? (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            )}
            <p className="flex-1 pt-0.5">{t.message}</p>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Show a short confirmation or error. Safe to call outside the provider (no-op). */
export function useAdminToast(): { toast: (message: string, tone?: ToastTone) => void } {
  const ctx = useContext(ToastContext);
  return ctx ?? NOOP_TOAST;
}

const NOOP_TOAST = { toast: () => {} };
