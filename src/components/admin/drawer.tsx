import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const DRAWER_CSS = `
@keyframes ops-drawer-in { from { transform: translateX(100%); } to { transform: none; } }
@keyframes ops-fade-in { from { opacity: 0; } to { opacity: 1; } }
.ops-drawer-panel { animation: ops-drawer-in 240ms cubic-bezier(0.2, 0.8, 0.2, 1); }
.ops-drawer-backdrop { animation: ops-fade-in 200ms ease-out; }
@media (prefers-reduced-motion: reduce) { .ops-drawer-panel, .ops-drawer-backdrop { animation: none; } }
`;

/** True when this panel is the top-most open dialog (a confirm modal may sit above it). */
function isTopmost(panel: HTMLElement | null): boolean {
  const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
  return dialogs.length > 0 && dialogs[dialogs.length - 1] === panel;
}

/**
 * Right-side sheet for record details. Esc and the backdrop close it, focus
 * moves into it and is restored on close, Tab is kept inside, and the page
 * behind does not scroll. Full width on small screens.
 *
 * Render confirm modals as siblings of the drawer (not inside `children`) so
 * they are not clipped by the panel.
 */
export function AdminDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Tailwind max-width class for the panel on larger screens. */
  width?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.focus();

    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (!isTopmost(panelRef.current)) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (previous && document.contains(previous)) previous.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <style>{DRAWER_CSS}</style>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close panel"
        className="ops-drawer-backdrop absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'ops-drawer-panel relative flex h-full w-full flex-col bg-[#f8fafc] text-slate-900 shadow-[-24px_0_60px_-20px_rgba(15,23,42,0.35)] outline-none',
          width,
        )}
      >
        <header className="flex items-start gap-3 border-b border-slate-200/80 bg-white px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate text-base font-semibold tracking-tight">{title}</h2>
            {subtitle ? <div className="mt-0.5 text-sm text-slate-500">{subtitle}</div> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer ? (
          <footer className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 bg-white px-5 py-3 sm:px-6">{footer}</footer>
        ) : null}
      </div>
    </div>
  );
}

/** Underlined tab strip for drawers. Pass counts to show a small badge. */
export function DrawerTabs<T extends string>({
  tabs,
  value,
  onChange,
  label = 'Sections',
}: {
  tabs: Array<{ id: T; label: string; count?: number }>;
  value: T;
  onChange: (id: T) => void;
  label?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-slate-200/80 bg-white px-3 sm:px-4">
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={cn(
              'relative inline-flex shrink-0 items-center gap-1.5 px-3 py-3 text-sm font-medium transition',
              active ? 'text-[#2563eb]' : 'text-slate-500 hover:text-slate-900',
            )}
          >
            {t.label}
            {t.count !== undefined ? (
              <span
                className={cn(
                  'rounded-full px-1.5 py-px text-[11px] tabular-nums',
                  active ? 'bg-blue-50 text-[#2563eb]' : 'bg-slate-100 text-slate-500',
                )}
              >
                {t.count}
              </span>
            ) : null}
            {active ? <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[#2563eb]" aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}
