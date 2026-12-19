import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  UserCircle,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Logo } from '@/components/layout/Logo';
import { cn } from '@/utils/cn';
import { Avatar } from '@/components/ui/Avatar';
import { homePathFor } from '@/utils/rolePaths';

interface NavItem {
  to: string;
  label: string;
  icon?: typeof Search;
}

export function Header() {
  const { user, status, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the open menus whenever the route changes (adjust state during
  // render — avoids an extra cascading render from an effect).
  const [lastPathname, setLastPathname] = useState(location.pathname);
  if (lastPathname !== location.pathname) {
    setLastPathname(location.pathname);
    setMobileOpen(false);
    setMenuOpen(false);
  }

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const isAuthenticated = status === 'authenticated' && !!user;
  const isTutor = user?.role === 'TUTOR';
  const isAdmin = user?.role === 'ADMIN';

  const navItems: NavItem[] = isAuthenticated
    ? isAdmin
      ? [
          { to: '/admin', label: 'Admin panel', icon: LayoutDashboard },
        ]
      : isTutor
      ? [
          { to: '/tutor/dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { to: '/tutor/sessions', label: 'Sessions', icon: CalendarDays },
          { to: '/wallet', label: 'Wallet', icon: Wallet },
          { to: '/tutors', label: 'Find tutors', icon: Search },
        ]
      : [
          { to: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { to: '/sessions', label: 'My sessions', icon: CalendarDays },
          { to: '/wallet', label: 'Wallet', icon: Wallet },
          { to: '/tutors', label: 'Find tutors', icon: Search },
        ]
    : [
        { to: '/tutors', label: 'Find tutors', icon: Search },
        { to: '/#how-it-works', label: 'How it works', icon: LayoutDashboard },
      ];

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('You have been signed out.');
      navigate('/');
    } catch {
      toast.error('We could not sign you out. Please try again.');
    }
  };

  const dashboardPath = homePathFor(user?.role);

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#05070d]/90 shadow-[0_12px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl supports-[backdrop-filter]:bg-[#05070d]/75">
      <div className="divider-glow pointer-events-none absolute inset-x-0 bottom-0" aria-hidden="true" />
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Logo />

        <nav aria-label="Main" className="hidden items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1 md:flex">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'rounded-full px-4 py-1.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400',
                  isActive
                    ? 'bg-volt-400 text-night-950 shadow-[0_8px_22px_-10px_rgba(212,255,36,0.7)]'
                    : 'text-white/70 hover:bg-white/[0.06] hover:text-white',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {isAuthenticated ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] py-1 pl-1 pr-3 text-sm font-semibold text-white/85 transition hover:border-cobalt-400/50 hover:bg-[rgba(21,88,201,0.18)] focus-visible:outline-2 focus-visible:outline-volt-400"
              >
                <Avatar name={user?.fullName ?? ''} size="sm" className="!h-8 !w-8" />
                <span className="max-w-[9rem] truncate">{user?.fullName}</span>
                <ChevronDown className="h-4 w-4 text-white/40" aria-hidden="true" />
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  className="glass-strong absolute right-0 z-50 mt-2 w-64 overflow-hidden !rounded-2xl py-1.5 !bg-[#0b1224]/95"
                >
                  <div className="mb-1 flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
                    <Avatar name={user?.fullName ?? ''} size="md" />
                    <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{user?.fullName}</p>
                    <p className="truncate text-xs text-white/50">{user?.email}</p>
                    <p className="mt-1 inline-flex rounded-full bg-[rgba(212,255,36,0.15)] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#D4FF24]">
                      {user?.role === 'TUTOR' ? 'Tutor' : 'Student'}
                    </p>
                    </div>
                  </div>
                  <Link
                    role="menuitem"
                    to={dashboardPath}
                    className="mx-1.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/75 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                    Dashboard
                  </Link>
                  <Link
                    role="menuitem"
                    to={isTutor ? '/tutor/sessions' : '/sessions'}
                    className="mx-1.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/75 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    Sessions
                  </Link>
                  <Link
                    role="menuitem"
                    to="/wallet"
                    className="mx-1.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/75 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    <Wallet className="h-4 w-4" aria-hidden="true" />
                    Wallet
                  </Link>
                  {!isTutor ? (
                    <Link
                      role="menuitem"
                      to="/student/profile"
                      className="mx-1.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/75 transition hover:bg-white/[0.06] hover:text-white"
                    >
                      <UserCircle className="h-4 w-4" aria-hidden="true" />
                      My profile
                    </Link>
                  ) : null}
                  <button
                    role="menuitem"
                    type="button"
                    onClick={handleLogout}
                    className="mx-1.5 mt-1 flex w-[calc(100%-0.75rem)] items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-rose-300 transition hover:bg-rose-500/10"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Log out
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              <ButtonLink to="/login" variant="ghost" size="sm">
                Log in
              </ButtonLink>
              <ButtonLink to="/register" variant="primary" size="sm">
                Create account
              </ButtonLink>
            </>
          )}
        </div>

        <button
          type="button"
          className="rounded-lg p-2 text-white/80 transition hover:bg-white/5 md:hidden"
          onClick={() => setMobileOpen((open) => !open)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? (
            <X className="h-6 w-6" aria-hidden="true" />
          ) : (
            <Menu className="h-6 w-6" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen ? (
        <div id="mobile-navigation" className="border-t border-white/[0.07] bg-[#05070d]/95 backdrop-blur-xl md:hidden">
          <nav aria-label="Mobile" className="container-page flex flex-col gap-1 py-4">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-3 text-base font-medium transition',
                    isActive
                      ? 'bg-[rgba(212,255,36,0.12)] text-[#D4FF24]'
                      : 'text-white/70 hover:bg-white/5 hover:text-white',
                  )
                }
              >
                {item.icon ? <item.icon className="h-5 w-5" aria-hidden="true" /> : null}
                {item.label}
              </NavLink>
            ))}

            <div className="divider-glow my-2" />

            {isAuthenticated ? (
              <>
                <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-white/40">
                  Signed in as {user?.fullName}
                </p>
                {!isTutor ? (
                  <NavLink
                    to="/student/profile"
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-base font-medium text-white/70 transition hover:bg-white/5 hover:text-white"
                  >
                    <UserCircle className="h-5 w-5" aria-hidden="true" />
                    My profile
                  </NavLink>
                ) : null}
                <Button variant="outline" fullWidth leftIcon={LogOut} onClick={handleLogout}>
                  Log out
                </Button>
              </>
            ) : (
              <div className="flex flex-col gap-2">
                <ButtonLink to="/login" variant="outline" fullWidth>
                  Log in
                </ButtonLink>
                <ButtonLink to="/register" variant="primary" fullWidth>
                  Create account
                </ButtonLink>
              </div>
            )}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
