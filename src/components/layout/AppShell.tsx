import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ClipboardCheck,
  Calendar, Clock, HelpCircle, Home,
  LogIn, LogOut, Menu, Search, ShieldCheck, User, Wallet, X,
} from 'lucide-react';
import { AnnouncementBanner } from '@/components/layout/AnnouncementBanner';
import { LogoMark } from '@/components/layout/Logo';
import { NotificationsMenu } from '@/components/layout/NotificationsMenu';
import { Avatar } from '@/components/ui/Avatar';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { cn } from '@/utils/cn';
import type { User as AuthUser, Review, Session } from '@/types';

interface NavItem { to: string; label: string; icon: typeof Home; badge?: number; }
interface AppShellProps { children: React.ReactNode; title: string; activeNav?: string; }

function SidebarContent({ user, isTutor, navItems, onLogout, onClose }: { user: AuthUser | null; isTutor: boolean; navItems: NavItem[]; onLogout: () => void; onClose: () => void }) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden" style={{ background: 'linear-gradient(180deg, #0a1124 0%, #05070d 60%, #030407 100%)' }}>
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-cobalt-500/25 blur-3xl" aria-hidden="true" />
      {/* Logo */}
      <div className="relative flex h-20 items-center px-6" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <Link to="/" className="flex items-center gap-3" onClick={onClose}>
          <LogoMark className="h-11 w-11" />
          <span className="font-display text-xl font-extrabold tracking-tight text-white">TutorUG</span>
        </Link>
      </div>

      {/* User card */}
      <div className="glass-strong relative mx-4 mt-5 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Avatar name={user?.fullName ?? '?'} src={user?.avatarUrl} size="md" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full" style={{ background: '#D4FF24', border: '2px solid #030407' }} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-white">{user?.fullName}</p>
            <span className="mt-1 inline-flex items-center rounded-full bg-volt-400/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-volt-400">
              {user?.role === 'ADMIN' ? 'Admin' : isTutor ? 'Tutor' : 'Student'}
            </span>
          </div>
        </div>
      </div>

      {/* Nav */}
      <p className="relative mt-6 px-7 text-[11px] font-bold uppercase tracking-[0.14em] text-white/30">Menu</p>
      <nav className="relative flex-1 space-y-1 px-3 py-3" aria-label="Sidebar">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onClose}
            className={({ isActive }) => cn(
              'group flex items-center gap-3 px-4 py-2.5 rounded-xl font-medium transition-all duration-150 text-sm',
              isActive ? 'font-bold text-white' : 'text-white/50 hover:text-white/90',
            )}
            style={({ isActive }) => isActive
              ? { background: 'linear-gradient(90deg, rgba(21,88,201,0.45) 0%, rgba(21,88,201,0.12) 100%)', boxShadow: 'inset 3px 0 0 #D4FF24, inset 0 1px 0 rgba(255,255,255,0.06)', paddingLeft: '13px' }
              : { paddingLeft: '16px' }
            }
          >
            {({ isActive }) => (
              <>
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-all duration-150 group-hover:bg-white/5" style={isActive ? { background: 'rgba(212,255,36,0.12)' } : undefined}>
                  <item.icon className="h-4 w-4" style={isActive ? { color: '#D4FF24' } : {}} />
                </div>
                <span className="flex-1">{item.label}</span>
                {item.badge != null && item.badge > 0 && (
                  <span className="rounded-full px-2 py-0.5 text-xs font-black" style={{ background: '#D4FF24', color: '#030407' }}>
                    {item.badge}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Logout */}
      <div className="relative p-4" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <button onClick={onLogout} className="flex w-full items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-white/40 transition-all duration-150 hover:text-white hover:bg-white/5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg">
            <LogOut className="h-4 w-4" />
          </div>
          Log out
        </button>
      </div>
    </div>
  );
}

const NO_SESSIONS: Session[] = [];
const NO_REVIEWS: Review[] = [];

/**
 * Shell for logged-out visitors on public in-app pages (`/tutors`,
 * `/tutors/:id`): no account sidebar, no bell, no private data fetches.
 */
function PublicShell({ children, title }: AppShellProps) {
  return (
    <div className="app-ambient min-h-dvh overflow-x-hidden">
      <header className="sticky top-0 z-30 backdrop-blur-xl" style={{ background: 'rgba(7,10,18,0.72)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" className="flex items-center gap-2" aria-label="TutorUG home">
              <LogoMark className="h-9 w-9" />
              <span className="hidden font-display text-lg font-extrabold tracking-tight text-white sm:inline">TutorUG</span>
            </Link>
            <span className="hidden h-6 w-px bg-white/10 sm:block" aria-hidden="true" />
            <h1 className="truncate text-lg font-bold text-white">{title}</h1>
          </div>
          <nav className="flex items-center gap-2" aria-label="Account">
            <Link to="/login" className="rounded-xl px-3 py-2 text-sm font-semibold text-white/70 transition hover:text-white">
              <LogIn className="mr-1.5 inline h-4 w-4" aria-hidden="true" />
              Log in
            </Link>
            <Link to="/register" className="btn-sheen rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-4 py-2 text-sm font-bold text-night-950 shadow-[0_10px_24px_-12px_rgba(212,255,36,0.8)] transition hover:-translate-y-px">
              Sign up
            </Link>
          </nav>
        </div>
      </header>
      <main className="animate-rise mx-auto min-w-0 max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}

export function AppShell({ children, title }: AppShellProps) {
  const { user } = useAuth();
  if (!user) return <PublicShell title={title}>{children}</PublicShell>;
  return <SignedInShell title={title} user={user}>{children}</SignedInShell>;
}

function SignedInShell({ children, title, user }: AppShellProps & { user: AuthUser }) {
  const { logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const isTutor = user.role === 'TUTOR';
  const isAdmin = user.role === 'ADMIN';

  // Live badge counts (not needed for admin)
  const sessionsState = useAsyncData(
    () => (isAdmin ? Promise.resolve(NO_SESSIONS) : services.sessions.listMine()),
    [isAdmin, user.id],
  );
  const sessions = sessionsState.data ?? NO_SESSIONS;
  const pendingCount = isTutor ? sessions.filter((s) => s.status === 'REQUESTED').length : 0;
  const upcomingCount = !isTutor && !isAdmin ? sessions.filter((s) => s.status === 'ACCEPTED').length : 0;

  // Tutor: fetch recent reviews for the bell
  const reviewsState = useAsyncData(
    () => (isTutor ? services.tutors.getReviews(user.id) : Promise.resolve(NO_REVIEWS)),
    [isTutor, user.id],
  );
  const recentReviews = reviewsState.data ?? NO_REVIEWS;

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    // Return focus to the toggle so keyboard users are not dropped on <body>.
    menuButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMobile();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, closeMobile]);

  const adminNavItems: NavItem[] = [
    { to: '/admin', label: 'Admin panel', icon: ShieldCheck },
  ];

  const navItems: NavItem[] = isAdmin
    ? adminNavItems
    : isTutor
    ? [
        { to: '/tutor/dashboard', label: 'Dashboard', icon: Home },
        { to: '/tutors', label: 'Find tutors', icon: Search },
        { to: '/sessions', label: 'Sessions', icon: Calendar, badge: pendingCount },
        { to: '/wallet', label: 'Wallet', icon: Wallet },
        { to: '/tutor/profile/edit', label: 'My profile', icon: User },
        { to: '/tutor/availability', label: 'Availability', icon: Clock },
        { to: '/tutor/assessment', label: 'Assessment', icon: ClipboardCheck },
        { to: '/help', label: 'Help', icon: HelpCircle },
      ]
    : [
        { to: '/student/dashboard', label: 'Dashboard', icon: Home },
        { to: '/tutors', label: 'Find tutors', icon: Search },
        { to: '/sessions', label: 'My sessions', icon: Calendar, badge: upcomingCount },
        { to: '/wallet', label: 'Wallet', icon: Wallet },
        { to: '/student/profile', label: 'Profile', icon: User },
        { to: '/help', label: 'Help', icon: HelpCircle },
      ];

  const handleLogout = async () => {
    try { await logout(); toast.success('You have been signed out.'); navigate('/'); }
    catch { toast.error('Could not sign you out. Please try again.'); }
  };

  return (
    <div className="app-ambient min-h-dvh overflow-x-hidden">
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 z-30" style={{ borderRight: '1px solid rgba(255,255,255,0.06)', boxShadow: '4px 0 32px rgba(0,0,0,0.5)' }}>
        <SidebarContent user={user} isTutor={isTutor} navItems={navItems} onLogout={handleLogout} onClose={() => setMobileOpen(false)} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/60" onClick={closeMobile} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col shadow-2xl">
            <SidebarContent user={user} isTutor={isTutor} navItems={navItems} onLogout={handleLogout} onClose={() => setMobileOpen(false)} />
            <button type="button" onClick={closeMobile} autoFocus className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-white/50 hover:text-white" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
          </aside>
        </div>
      )}

      <div className="lg:pl-72 min-w-0 w-full">
        <header className="sticky top-0 z-30 backdrop-blur-xl" style={{ background: 'rgba(7,10,18,0.72)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button ref={menuButtonRef} type="button" className="lg:hidden grid h-10 w-10 place-items-center rounded-xl text-white/60 hover:text-white transition" style={{ border: '1px solid rgba(21,88,201,0.3)' }} onClick={() => setMobileOpen(true)} aria-label="Open navigation" aria-expanded={mobileOpen}>
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="text-lg font-bold text-white">{title}</h1>
            </div>
            <div className="flex items-center gap-3">
              <NotificationsMenu key={user.id} userId={user.id} sessions={sessions} isTutor={isTutor} recentReviews={recentReviews} />
              <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3">
                <Avatar name={user.fullName ?? '?'} src={user.avatarUrl} size="sm" />
                <span className="hidden sm:inline text-sm font-semibold text-white">{user.fullName}</span>
              </div>
            </div>
          </div>
        </header>
        <main className="animate-rise mx-auto min-w-0 max-w-[1400px] px-4 py-8 sm:px-6 lg:px-10">
          {!isAdmin && <AnnouncementBanner key={user.id} />}
          {children}
        </main>
      </div>
    </div>
  );
}

export function MobileMenuClose({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-white/50 hover:text-white" aria-label="Close menu">
      <X className="h-5 w-5" />
    </button>
  );
}
