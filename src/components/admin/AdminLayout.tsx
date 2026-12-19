import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  ChevronRight,
  ExternalLink,
  Hourglass,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/utils/cn';
import type { AdminSession, AdminUser } from '@/services/admin.types';
import { ADMIN_NAV, ADMIN_NAV_GROUPS, type AdminSection, type AttentionItem } from './adminNav';
import { CommandPalette } from './CommandPalette';
import { AdminToastProvider } from './ui';

export type { AdminSection } from './adminNav';

const ATTENTION_ICON: Record<AttentionItem['kind'], { icon: LucideIcon; className: string }> = {
  dispute: { icon: AlertTriangle, className: 'bg-amber-50 text-amber-600 ring-amber-100' },
  stale: { icon: Hourglass, className: 'bg-blue-50 text-blue-600 ring-blue-100' },
  tutor: { icon: BadgeCheck, className: 'bg-violet-50 text-violet-600 ring-violet-100' },
  debt: { icon: Wallet, className: 'bg-rose-50 text-rose-600 ring-rose-100' },
};

/**
 * Full-screen admin console ("command center"): a navy gradient sidebar and a
 * light working area, so it is never mistaken for the student or tutor app.
 */
export function AdminLayout({
  section,
  onNavigate,
  badges = {},
  attention = [],
  onRefresh,
  refreshing,
  users = null,
  sessions = null,
  children,
}: {
  section: AdminSection;
  onNavigate: (section: AdminSection) => void;
  /** Count badges on nav items, e.g. open disputes. Zero or missing hides the badge. */
  badges?: Partial<Record<AdminSection, number>>;
  /** Items for the bell menu. */
  attention?: AttentionItem[];
  onRefresh: () => void;
  refreshing: boolean;
  /** For the command palette. */
  users?: AdminUser[] | null;
  sessions?: AdminSession[] | null;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const current = ADMIN_NAV.find((n) => n.id === section) ?? ADMIN_NAV[0];
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  // ⌘K / Ctrl+K / "/" open the command palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    if (!bellOpen) return;
    const onDown = (e: PointerEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setBellOpen(false);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [bellOpen]);

  const openLink = (link: string) => {
    setBellOpen(false);
    navigate({ pathname: '/admin', search: link });
    window.scrollTo({ top: 0 });
  };

  const nav = (
    <nav aria-label="Admin sections" className="admin-scroll flex-1 overflow-y-auto px-3">
      {ADMIN_NAV_GROUPS.map((group) => (
        <div key={group} className="mb-5">
          <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">{group}</p>
          <ul className="space-y-0.5">
            {ADMIN_NAV.filter((n) => n.group === group).map(({ id, label, icon: Icon }) => {
              const active = id === section;
              const badge = badges[id] ?? 0;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(id);
                      setMenuOpen(false);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition',
                      active
                        ? 'bg-gradient-to-r from-[#2563eb]/35 to-[#2563eb]/5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                        : 'text-slate-400 hover:bg-white/[0.04] hover:text-white',
                    )}
                  >
                    {active ? (
                      <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-[#60a5fa]" aria-hidden="true" />
                    ) : null}
                    <span
                      className={cn(
                        'grid h-7 w-7 shrink-0 place-items-center rounded-lg transition',
                        active ? 'bg-[#2563eb] text-white shadow-[0_4px_14px_-4px_rgba(37,99,235,0.8)]' : 'bg-white/[0.04] group-hover:bg-white/[0.08]',
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="flex-1 text-left">{label}</span>
                    {badge > 0 ? (
                      <span
                        className={cn(
                          'min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums',
                          id === 'disputes' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200',
                        )}
                      >
                        {badge}
                        <span className="sr-only"> waiting</span>
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const sidebar = (
    <div className="admin-sidebar flex h-full flex-col py-5">
      <div className="mb-7 flex items-center gap-3 px-5">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#3b82f6] to-[#7c3aed] shadow-[0_8px_20px_-8px_rgba(59,130,246,0.9)]">
          <ShieldCheck className="h-[18px] w-[18px] text-white" aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm font-semibold tracking-tight text-white">Tutor UG</p>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-blue-300/70">Command center</p>
        </div>
      </div>
      {nav}
      <div className="mx-3 mt-2 rounded-2xl border border-white/[0.07] bg-white/[0.04] p-3">
        <div className="flex items-center gap-3">
          <Avatar name={user?.fullName ?? 'Admin'} src={user?.avatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.fullName ?? 'Admin'}</p>
            <p className="truncate text-xs text-slate-400" title={user?.email}>
              {user?.email}
            </p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-2 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Public site
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-2 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Log out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <AdminToastProvider>
      <div className="min-h-screen bg-[#f4f6fb] font-sans text-slate-900 antialiased">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>

        {menuOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
            <button
              type="button"
              aria-label="Close menu"
              className="admin-fade-in absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
              onClick={() => setMenuOpen(false)}
            />
            <aside className="admin-slide-in absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">
              {sidebar}
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="absolute right-3 top-5 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </aside>
          </div>
        ) : null}

        <div className="lg:pl-64">
          <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
            <div className="flex items-center gap-2 px-4 py-3 sm:gap-3 sm:px-8">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white lg:hidden"
                aria-label="Open menu"
                aria-expanded={menuOpen}
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1">
                <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-xs text-slate-400 sm:flex">
                  <button type="button" onClick={() => onNavigate('overview')} className="hover:text-slate-700">
                    Admin
                  </button>
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                  <span>{current.group}</span>
                </nav>
                <h1 className="truncate text-lg font-semibold leading-tight tracking-tight sm:text-xl">{current.label}</h1>
                <p className="hidden truncate text-xs text-slate-500 md:block">{current.description}</p>
              </div>

              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="hidden h-10 w-72 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 text-sm text-slate-400 transition hover:border-slate-300 hover:bg-white md:flex xl:w-80"
                aria-label="Search users, sessions and pages"
                aria-keyshortcuts="Control+K Meta+K /"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span className="flex-1 text-left">Search users, sessions…</span>
                <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">⌘K</kbd>
              </button>
              <IconButton label="Search" icon={Search} className="md:hidden" onClick={() => setPaletteOpen(true)} />

              <div ref={bellRef} className="relative">
                <button
                  type="button"
                  onClick={() => setBellOpen((o) => !o)}
                  aria-label={`Needs attention: ${attention.length} item${attention.length === 1 ? '' : 's'}`}
                  aria-expanded={bellOpen}
                  aria-haspopup="true"
                  className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
                  {attention.length > 0 ? (
                    <span className="absolute -right-1.5 -top-1.5 min-w-[1.25rem] rounded-full bg-rose-500 px-1 text-center text-[10.5px] font-bold leading-5 text-white ring-2 ring-white tabular-nums">
                      {attention.length > 99 ? '99+' : attention.length}
                    </span>
                  ) : null}
                </button>
                {bellOpen ? (
                  <div className="admin-pop-in fixed inset-x-3 top-16 z-40 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_24px_60px_-20px_rgba(15,23,42,0.4)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <p className="text-sm font-semibold">Needs attention</p>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                        {attention.length}
                      </span>
                    </div>
                    {attention.length === 0 ? (
                      <div className="px-4 py-10 text-center">
                        <BadgeCheck className="mx-auto h-8 w-8 text-emerald-500" aria-hidden="true" />
                        <p className="mt-2 text-sm font-medium">All clear</p>
                        <p className="text-xs text-slate-500">No disputes, stuck requests or tutors waiting.</p>
                      </div>
                    ) : (
                      <ul className="admin-scroll max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
                        {attention.slice(0, 30).map((item) => {
                          const meta = ATTENTION_ICON[item.kind];
                          const Icon = meta.icon;
                          return (
                            <li key={item.id}>
                              <button
                                type="button"
                                onClick={() => openLink(item.link)}
                                className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                              >
                                <span className={cn('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1', meta.className)}>
                                  <Icon className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-medium text-slate-900">{item.title}</span>
                                  <span className="block truncate text-xs text-slate-500">{item.detail}</span>
                                </span>
                                <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                ) : null}
              </div>

              <IconButton
                label="Refresh data"
                icon={RefreshCw}
                onClick={onRefresh}
                disabled={refreshing}
                iconClassName={refreshing ? 'animate-spin' : undefined}
              />
              <div className="hidden pl-1 sm:block lg:hidden" title={user?.fullName}>
                <Avatar name={user?.fullName ?? 'Admin'} src={user?.avatarUrl} size="sm" />
              </div>
            </div>
          </header>
          <main id="admin-main" className="mx-auto max-w-[1600px] px-4 py-6 sm:px-8 sm:py-8">
            {children}
          </main>
        </div>

        <CommandPalette key={paletteOpen ? 'open' : 'closed'} open={paletteOpen} onClose={closePalette} users={users} sessions={sessions} />
      </div>
    </AdminToastProvider>
  );
}

function IconButton({
  label,
  icon: Icon,
  onClick,
  disabled,
  className,
  iconClassName,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  iconClassName?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        'grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60',
        className,
      )}
    >
      <Icon className={cn('h-[18px] w-[18px]', iconClassName)} aria-hidden="true" />
    </button>
  );
}
