import { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import {
  ArrowRight, BadgeCheck, BookOpen, Calendar, CalendarDays, Check, ChevronDown, Clock,
  GraduationCap, Heart, LayoutDashboard, Mail, Menu, MessageCircle, Quote, Search,
  Shield, Smartphone, Sparkles, Star, TrendingUp, Users, Wallet, X, XCircle,
} from 'lucide-react';
import { LogoMark } from '@/components/layout/Logo';
import { Avatar } from '@/components/ui/Avatar';
import { PLATFORM_FEE_PERCENT } from '@/app/config';
import { FAQS, HOW_IT_WORKS } from '@/content/faq';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { asset } from '@/utils/asset';
import { cn } from '@/utils/cn';
import { formatRate } from '@/utils/format';
import type { TutorSummary } from '@/types';
import { homePathFor } from '@/utils/rolePaths';
import { ParticleField } from '@/components/ui/ParticleField';

/* ── Shared styles ── */
const BTN_PRIMARY =
  'btn-sheen inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 font-bold text-night-950 ' +
  'shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_12px_32px_-12px_rgba(212,255,36,0.75)] transition-all duration-200 ' +
  'hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_16px_40px_-12px_rgba(212,255,36,0.95)] ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400';
const BTN_GHOST =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] font-bold text-white backdrop-blur ' +
  'transition-all duration-200 hover:-translate-y-0.5 hover:border-cobalt-400/70 hover:bg-[rgba(21,88,201,0.2)] ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400';
const NAV_LINK =
  'rounded-full px-3.5 py-2 text-sm font-semibold text-white/75 transition hover:bg-white/[0.06] hover:text-white ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400';

function prefersReducedMotion() {
  if (typeof window === 'undefined') return true;
  if (typeof window.IntersectionObserver === 'undefined') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/* ── Scroll-fade hook ──
 * Content starts visible when the user prefers reduced motion (or the browser
 * has no IntersectionObserver), so nothing can ever be stuck invisible. */
function useFadeIn<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(prefersReducedMotion);
  useEffect(() => {
    if (visible) return undefined;
    const el = ref.current; if (!el) return undefined;
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );
    obs.observe(el);
    // Safety net: never leave content hidden if the observer does not fire.
    const timer = window.setTimeout(() => setVisible(true), 2500);
    return () => { obs.disconnect(); window.clearTimeout(timer); };
  }, [visible]);
  return { ref, visible };
}

function fade(visible: boolean) {
  return cn(
    'transition-all duration-700 ease-out motion-reduce:transition-none',
    visible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0',
  );
}

/* ── Section heading ── */
function SectionHeading({
  eyebrow, title, accent, sub, align = 'center', className,
}: {
  eyebrow: string; title: string; accent?: string; sub?: string; align?: 'center' | 'left'; className?: string;
}) {
  return (
    <div className={cn(align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl', className)}>
      <p className={cn('eyebrow', align === 'center' && 'justify-center')}>{eyebrow}</p>
      <h2 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
        {title}{accent ? <> <span className="text-gradient">{accent}</span></> : null}
      </h2>
      {sub ? <p className="mt-4 text-lg leading-relaxed text-white/60">{sub}</p> : null}
    </div>
  );
}

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-volt-400" aria-label="TutorUG home">
      <LogoMark className="h-11 w-11 sm:h-12 sm:w-12" />
      <span className="font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
        Tutor<span className="text-volt-400">UG</span>
      </span>
    </Link>
  );
}

const NAV_ITEMS = [
  { label: 'Find tutors', href: '/tutors', icon: Search, route: true },
  { label: 'How it works', href: '#how-it-works', icon: BookOpen, route: false },
  { label: 'Pricing', href: '#pricing', icon: Wallet, route: false },
  { label: 'Become a tutor', href: '#become-tutor', icon: GraduationCap, route: false },
  { label: 'FAQ', href: '#faq', icon: MessageCircle, route: false },
];

function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // Anything rendered above the page (e.g. the demo-mode banner) pushes the
  // fixed bar down until it scrolls away, so the bar never covers it.
  const [offset, setOffset] = useState(0);
  const { user, status } = useAuth();
  const isSignedIn = status === 'authenticated' && !!user;
  const dashboardPath = homePathFor(user?.role);
  useEffect(() => {
    const h = () => {
      setScrolled(window.scrollY > 20);
      const top = document.getElementById('main-content')?.getBoundingClientRect().top ?? 0;
      setOffset(Math.max(0, Math.round(top)));
    };
    h();
    window.addEventListener('scroll', h, { passive: true });
    window.addEventListener('resize', h);
    return () => { window.removeEventListener('scroll', h); window.removeEventListener('resize', h); };
  }, []);
  return (
    <header
      style={{ top: offset }}
      className={cn(
        'fixed top-0 left-0 right-0 z-50 transition-all duration-300',
        // No backdrop-filter while the menu is open: it would trap the
        // full-screen fixed menu inside the bar.
        scrolled && !mobileMenuOpen
          ? 'border-b border-white/[0.08] bg-[#05070d]/85 shadow-[0_12px_40px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl'
          : 'border-b border-transparent bg-transparent',
      )}
    >
      <nav className="container-page flex h-16 items-center justify-between gap-4 sm:h-20">
        <Logo />
        <div className="hidden items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1 backdrop-blur lg:flex">
          {NAV_ITEMS.map((item) => item.route
            ? <Link key={item.label} to={item.href} className={NAV_LINK}>{item.label}</Link>
            : <a key={item.label} href={item.href} className={NAV_LINK}>{item.label}</a>)}
        </div>
        <div className="hidden items-center gap-2 lg:flex">
          {isSignedIn ? (
            <Link to={dashboardPath} className={cn(BTN_PRIMARY, 'px-5 py-2.5 text-sm')}>
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />Dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-white/80 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-volt-400">Log in</Link>
              <Link to="/register" className={cn(BTN_PRIMARY, 'px-5 py-2.5 text-sm')}>Get started</Link>
            </>
          )}
        </div>
        <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-white lg:hidden" aria-label="Menu" aria-expanded={mobileMenuOpen}>
          {mobileMenuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </nav>
      {mobileMenuOpen && (
        <div className="app-ambient fixed inset-0 z-50 flex flex-col overflow-y-auto lg:hidden">
          <div className="flex h-16 shrink-0 items-center justify-between px-4">
            <Logo />
            <button onClick={() => setMobileMenuOpen(false)} className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-white" aria-label="Close menu"><X aria-hidden="true" /></button>
          </div>
          <div className="flex flex-1 flex-col gap-2 px-4 py-6">
            {NAV_ITEMS.map((item) => {
              const cls = 'glass flex items-center gap-3 !rounded-2xl px-4 py-3.5 font-semibold text-white/85';
              const inner = (
                <>
                  <span className="icon-tile icon-tile-cobalt h-9 w-9"><item.icon className="h-4 w-4" aria-hidden="true" /></span>
                  {item.label}
                  <ArrowRight className="ml-auto h-4 w-4 text-white/35" aria-hidden="true" />
                </>
              );
              return item.route
                ? <Link key={item.label} to={item.href} onClick={() => setMobileMenuOpen(false)} className={cls}>{inner}</Link>
                : <a key={item.label} href={item.href} onClick={() => setMobileMenuOpen(false)} className={cls}>{inner}</a>;
            })}
            <div className="divider-glow my-4" />
            <div className="flex flex-col gap-3">
              {isSignedIn ? (
                <Link to={dashboardPath} onClick={() => setMobileMenuOpen(false)} className={cn(BTN_PRIMARY, 'px-6 py-3.5')}>Go to dashboard</Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)} className={cn(BTN_GHOST, 'px-6 py-3.5')}>Log in</Link>
                  <Link to="/register" onClick={() => setMobileMenuOpen(false)} className={cn(BTN_PRIMARY, 'px-6 py-3.5')}>Get started</Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

const PROOF_FACES = ['/img/tutor-1.jpg', '/img/student-aisha.jpg', '/img/tutor-3.jpg', '/img/student-brian.jpg'];

function Hero() {
  const [animate] = useState(() => !prefersReducedMotion());
  return (
    <section className="relative overflow-hidden pt-28 pb-20 sm:pt-36 sm:pb-24 lg:pt-40 lg:pb-32">
      <div className="absolute inset-0">
        <img src={asset('/img/university-campus.jpg')} alt="" aria-hidden="true" width={1600} height={1041} fetchPriority="high" className="h-full w-full object-cover object-center opacity-60" />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(120deg, rgba(3,4,7,0.97) 0%, rgba(3,4,7,0.86) 45%, rgba(11,31,74,0.78) 100%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(50rem 30rem at 85% 30%, rgba(21,88,201,0.35), transparent 60%), radial-gradient(30rem 20rem at 10% 90%, rgba(212,255,36,0.07), transparent 60%)' }} />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#05070d]" />
      </div>
      {animate && <ParticleField count={45} speed={0.35} maxAlpha={0.45} />}
      <div className="bg-dot-grid pointer-events-none absolute inset-0 opacity-30 [mask-image:radial-gradient(ellipse_at_30%_40%,black,transparent_70%)]" />

      <div className="container-page animate-rise relative">
        <div className="grid items-center gap-14 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div>
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-volt-400/25 bg-volt-400/[0.08] py-1.5 pl-1.5 pr-4 backdrop-blur">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-volt-400 text-night-950"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /></span>
              <span className="text-xs font-bold leading-snug text-volt-300 sm:text-sm">Peer-to-Peer for University Students in Uganda</span>
            </div>
            <h1 className="mt-7 font-display text-[2.6rem] font-extrabold leading-[1.02] tracking-tight text-white sm:text-6xl lg:text-7xl">
              Ace your{' '}
              <span className="relative inline-block">
                <span className="text-gradient">course units</span>
                <svg className="absolute -bottom-2 left-0 w-full" height="14" viewBox="0 0 280 14" fill="none" aria-hidden="true">
                  <path d="M3 11C70 4 210 4 277 11" stroke="url(#heroUnderline)" strokeWidth="5" strokeLinecap="round"/>
                  <defs><linearGradient id="heroUnderline" x1="0" x2="280" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop stopColor="#D4FF24"/><stop offset="1" stopColor="#5F8FFF"/></linearGradient></defs>
                </svg>
              </span>
              <br />with a fellow student
            </h1>
            <p className="mt-7 max-w-xl text-base leading-relaxed text-white/70 sm:text-lg">
              TutorUG connects university students to help each other succeed. Learn from someone who aced it, or earn by teaching what you know. Pay from your wallet with MTN MoMo or Airtel Money — held safely in escrow until your session is done.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:gap-4">
              <Link to="/tutors" className={cn(BTN_PRIMARY, 'group px-7 py-4 text-base sm:text-lg')}>
                Find a tutor <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" aria-hidden="true" />
              </Link>
              <a href="#become-tutor" className={cn(BTN_GHOST, 'px-7 py-4 text-base sm:text-lg')}>
                Start earning <Wallet className="h-5 w-5 text-volt-400" aria-hidden="true" />
              </a>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
              <div className="flex items-center gap-3">
                <div className="flex -space-x-3">
                  {PROOF_FACES.map((src) => (
                    <img key={src} src={asset(src)} alt="" aria-hidden="true" loading="lazy" decoding="async" width={44} height={44} className="h-11 w-11 rounded-full object-cover ring-2 ring-[#070a12]" />
                  ))}
                </div>
                <div>
                  <p className="font-bold text-white">Students across Uganda</p>
                  <p className="text-sm text-volt-300">Learning &amp; earning together</p>
                </div>
              </div>
              <div className="hidden h-10 w-px bg-white/10 sm:block" />
              <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/65">
                {['Free to join', 'Escrow-protected', 'MoMo & Airtel'].map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-volt-400" aria-hidden="true" />{t}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Visual composition */}
          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="pointer-events-none absolute -inset-6 rounded-[2.5rem] bg-[radial-gradient(closest-side,rgba(21,88,201,0.55),transparent)] blur-2xl" />
            <div className="ring-gradient relative overflow-hidden rounded-[2rem] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.9)]">
              <img src={asset('/img/tutor-teaching.jpg')} alt="A student tutor explaining a concept" width={1067} height={1600} className="h-[440px] w-full object-cover sm:h-[520px]" />
              <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(3,4,7,0.92) 0%, rgba(3,4,7,0.25) 55%, rgba(21,88,201,0.15) 100%)' }} />
              <div className="glass absolute bottom-4 left-4 right-4 !rounded-2xl px-4 py-4 sm:bottom-6 sm:left-6 sm:right-6 sm:px-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">Set by your tutor</p>
                    <p className="font-display text-lg font-extrabold text-white"><span className="num">from UGX 2,000</span> <span className="text-sm font-semibold text-white/55">/ hr</span></p>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-white/55"><Shield className="h-3.5 w-3.5 text-volt-400" aria-hidden="true" />Held in escrow until complete</p>
                  </div>
                  <Link to="/tutors" className={cn(BTN_PRIMARY, 'shrink-0 px-4 py-2.5 text-sm')}>Book now</Link>
                </div>
              </div>
            </div>

            <div className="glass animate-float absolute right-3 top-6 sm:-right-6 sm:top-8 !rounded-2xl px-4 py-3 sm:-right-6">
              <div className="flex items-center gap-3">
                <span className="icon-tile icon-tile-volt h-10 w-10"><Shield className="h-5 w-5" aria-hidden="true" /></span>
                <div>
                  <p className="text-sm font-bold text-white">Escrow Protected</p>
                  <p className="text-xs text-white/55">MTN MoMo &amp; Airtel Money</p>
                </div>
              </div>
            </div>
            <div className="glass absolute left-3 top-[30%] sm:-left-8 !rounded-2xl px-4 py-3 sm:-left-8">
              <div className="flex items-center gap-1 text-volt-400" aria-hidden="true">
                {Array.from({ length: 5 }).map((_, i) => <Star key={i} className="h-3.5 w-3.5 fill-current" />)}
              </div>
              <p className="mt-1 font-display text-2xl font-extrabold text-white"><span className="num">4.9</span></p>
              <p className="text-xs text-white/55">Avg tutor rating</p>
            </div>
            <div className="glass absolute -left-2 bottom-44 hidden !rounded-2xl px-4 py-3 sm:block lg:-left-12">
              <div className="flex items-center gap-3">
                <Avatar name="Sarah Namutebi" size="sm" />
                <div>
                  <p className="text-sm font-bold text-white">Session booked</p>
                  <p className="text-xs text-white/55">Calculus · Tue 4:00 PM</p>
                </div>
                <span className="icon-tile icon-tile-emerald ml-1 h-8 w-8 !rounded-lg"><Check className="h-4 w-4" aria-hidden="true" /></span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Subject marquee ── */
const SUBJECTS = ['Calculus','Data Structures','Organic Chemistry','Microeconomics','Linear Algebra','Database Systems','Thermodynamics','Statistics','Business Law','Anatomy','Operating Systems','Accounting','Fluid Mechanics','Pharmacology','Computer Networks','Genetics'];
const EDGE_MASK = '[mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]';
function Marquee() {
  const items = [...SUBJECTS, ...SUBJECTS];
  return (
    <div className="relative border-y border-white/[0.06] bg-gradient-to-r from-cobalt-700/40 via-cobalt-500/30 to-cobalt-700/40 py-4">
      <div className={cn('overflow-hidden', EDGE_MASK)}>
        <div className="flex gap-3 whitespace-nowrap" style={{ animation: 'marquee 40s linear infinite', width: 'max-content' }}>
          {items.map((s, i) => (
            <span key={i} aria-hidden={i >= SUBJECTS.length ? 'true' : undefined} className={cn(
              'inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold',
              i % 4 === 0 ? 'border-volt-400/30 bg-volt-400/10 text-volt-300' : 'border-white/10 bg-white/[0.04] text-white/80',
            )}>
              <span className="text-volt-400/70" aria-hidden="true">✦</span>{s}
            </span>
          ))}
        </div>
      </div>
      <style>{`@keyframes marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }`}</style>
    </div>
  );
}

/* ── Stats bar ── */
interface TutorStats {
  tutorCount: number;
  sessionCount: number;
  reviewCount: number;
  averageRating: number | null;
}

function StatItem({ value, label, icon: Icon, tint }: { value: string; label: string; icon: typeof Users; tint: string }) {
  return (
    <div className="flex flex-col items-start gap-3 px-2 py-2 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
      <span className={cn('icon-tile h-12 w-12', tint)}><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <div>
        <p className="num font-display text-3xl font-extrabold leading-none text-white sm:text-4xl">{value}</p>
        <p className="mt-1.5 text-sm font-medium text-white/60">{label}</p>
      </div>
    </div>
  );
}

function StatsBar({ stats, loading, error }: { stats: TutorStats | null; loading: boolean; error: boolean }) {
  const { ref, visible } = useFadeIn<HTMLElement>();
  const value = (n: number | null | undefined, formatter?: (value: number) => string) => {
    if (loading || error || n === null || n === undefined) return '—';
    return formatter ? formatter(n) : n.toLocaleString();
  };
  return (
    <section ref={ref} className={cn('relative py-14 sm:py-16', fade(visible))}>
      <div className="container-page">
        <div className="glass grid grid-cols-2 gap-x-2 gap-y-5 !rounded-3xl p-4 sm:gap-4 sm:p-6 lg:grid-cols-4 lg:divide-x lg:divide-white/[0.07]">
          <StatItem icon={Users} tint="icon-tile-cobalt" value={value(stats?.tutorCount)} label="Peer tutors" />
          <StatItem icon={Calendar} tint="icon-tile-emerald" value={value(stats?.sessionCount)} label="Sessions completed" />
          <StatItem icon={MessageCircle} tint="icon-tile-violet" value={value(stats?.reviewCount)} label="Reviews" />
          <StatItem icon={Star} tint="icon-tile-volt" value={value(stats?.averageRating, (n) => n.toFixed(1))} label="Average rating" />
        </div>
        <p className="mt-4 flex items-center justify-center gap-2 text-center text-xs text-white/50">
          <span className={cn('h-1.5 w-1.5 rounded-full', error ? 'bg-amber-400' : 'bg-emerald-400')} aria-hidden="true" />
          {error ? 'Tutor figures are unavailable right now.' : 'Live figures from the tutor directory.'}
        </p>
      </div>
    </section>
  );
}

/* ── Universities strip ── */
const UNIVERSITIES = [
  { name: 'Makerere University', logo: '/img/universities/makerere.png' },
  { name: 'Kyambogo University', logo: '/img/universities/kyambogo.png' },
  { name: 'Uganda Christian University', logo: '/img/universities/ucu.png' },
  { name: 'MUST', logo: '/img/universities/must.png' },
  { name: 'Gulu University', logo: '/img/universities/gulu.png' },
  { name: 'Nkumba University', logo: '/img/universities/nkumba.png' },
  { name: 'Busitema University', logo: '/img/universities/busitema.png' },
  { name: 'Kabale University', logo: '/img/universities/kabale.png' },
  { name: 'MUBS', logo: '/img/universities/mubs.png' },
];
function UniversitiesStrip() {
  const { ref, visible } = useFadeIn<HTMLElement>();
  const items = [...UNIVERSITIES, ...UNIVERSITIES];
  return (
    <section ref={ref} className={cn('pb-16 sm:pb-20', fade(visible))}>
      <div className="container-page mb-6 flex items-center gap-4">
        <div className="divider-glow flex-1" />
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Built for students at</p>
        <div className="divider-glow flex-1" />
      </div>
      <div className={cn('overflow-hidden', EDGE_MASK)}>
        <div className="flex gap-4 whitespace-nowrap py-1" style={{ animation: 'marquee 36s linear infinite', width: 'max-content' }}>
          {items.map((u, i) => (
            <span key={i} aria-hidden={i >= UNIVERSITIES.length ? 'true' : undefined} className="glass inline-flex items-center gap-3 !rounded-2xl py-2 pl-2 pr-5 text-sm font-semibold text-white/70">
              <span className="grid h-10 w-20 shrink-0 place-items-center rounded-xl bg-white px-2">
                <img src={asset(u.logo)} alt="" aria-hidden="true" loading="lazy" decoding="async" height={28} className="max-h-7 w-auto max-w-full object-contain" />
              </span>
              {u.name}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── How it works ── */
function HowItWorks() {
  const { ref, visible } = useFadeIn();
  const icons = [Search, Calendar, Shield, Heart];
  const tints = ['icon-tile-cobalt', 'icon-tile-violet', 'icon-tile-volt', 'icon-tile-emerald'];
  const steps = HOW_IT_WORKS.map((step, i) => ({ ...step, icon: icons[i] ?? Search, tint: tints[i] ?? 'icon-tile-cobalt' }));
  return (
    <section id="how-it-works" className="relative scroll-mt-20 border-y border-white/[0.05] bg-[#080c18]/70 py-20 sm:py-24 lg:py-28">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(40rem_20rem_at_50%_0%,rgba(21,88,201,0.18),transparent_70%)]" />
      <div className="container-page relative">
        <SectionHeading eyebrow="Four simple steps" title="How it" accent="works" sub="Four simple steps to start learning" />
        <div ref={ref} className={cn('relative mt-16', fade(visible))}>
          {/* Connector line (desktop) */}
          <div className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-7 hidden h-px bg-gradient-to-r from-cobalt-400/0 via-cobalt-400/60 to-volt-400/0 lg:block" aria-hidden="true" />
          <ol className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, idx) => (
              <li key={idx} className="relative flex flex-col items-center text-center" style={{ transitionDelay: `${idx * 80}ms` }}>
                <span className="relative z-10 grid h-14 w-14 place-items-center rounded-full border border-cobalt-400/40 bg-[#0b1430] font-display text-lg font-extrabold text-volt-400 shadow-[0_0_0_6px_rgba(8,12,24,1),0_0_30px_-6px_rgba(21,88,201,0.8)]">
                  {step.num}
                </span>
                <div className="glass glass-hover mt-6 flex w-full flex-1 flex-col items-center p-6 sm:p-7">
                  <span className={cn('icon-tile h-12 w-12', step.tint)}><step.icon className="h-6 w-6" aria-hidden="true" /></span>
                  <h3 className="mt-5 font-display text-xl font-extrabold text-white">{step.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-white/60">{step.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-12 flex justify-center">
          <Link to="/tutors" className={cn(BTN_GHOST, 'px-6 py-3 text-sm')}>Browse tutors <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  );
}

/* ── Before / After ── */
function BeforeAfter() {
  const { ref, visible } = useFadeIn();
  const before = [
    'Studying alone with no guidance',
    'Private tutors charging UGX 50k+ a session',
    'Lecturers too busy to explain again',
    'Failing exams, repeating course units',
    'No one who understands your syllabus',
  ];
  const after = [
    'Learn from a student who aced it',
    'Affordable sessions from UGX 2,000',
    'Peer who explains it the right way',
    'Pass with confidence, move forward',
    'Tutor who sat the exact same exam',
  ];
  return (
    <section className="py-20 sm:py-24">
      <div className="container-page">
        <div className="mx-auto mb-14 max-w-2xl text-center">
          <p className="eyebrow justify-center">Before &amp; after</p>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Life <span className="text-rose-300">before</span> vs{' '}
            <span className="text-volt-400">after</span> TutorUG
          </h2>
          <p className="mt-4 text-lg text-white/60">The difference is real</p>
        </div>
        <div ref={ref} className={cn('relative grid gap-6 md:grid-cols-2', fade(visible))}>
          <span className="absolute left-1/2 top-1/2 z-10 hidden h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-[#0b1020] font-display text-sm font-extrabold text-white shadow-xl md:grid" aria-hidden="true">VS</span>
          {/* Before */}
          <div className="glass !rounded-3xl p-6 sm:p-8" style={{ background: 'linear-gradient(160deg, rgba(244,63,94,0.09), rgba(13,21,38,0.75) 60%)', borderColor: 'rgba(251,113,133,0.2)' }}>
            <div className="mb-6 flex items-center gap-3">
              <span className="icon-tile icon-tile-rose h-12 w-12"><XCircle className="h-6 w-6" aria-hidden="true" /></span>
              <h3 className="font-display text-2xl font-extrabold text-white">Without TutorUG</h3>
            </div>
            <ul className="flex flex-col gap-3">
              {before.map((item, i) => (
                <li key={i} className="flex items-start gap-3 rounded-xl border border-white/[0.04] bg-white/[0.02] px-3 py-2.5">
                  <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-rose-500/20">
                    <X className="h-3 w-3 text-rose-300" aria-hidden="true" />
                  </span>
                  <span className="text-white/65">{item}</span>
                </li>
              ))}
            </ul>
          </div>
          {/* After */}
          <div className="glass-strong ring-gradient !rounded-3xl p-6 sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <span className="icon-tile icon-tile-volt h-12 w-12"><TrendingUp className="h-6 w-6" aria-hidden="true" /></span>
              <h3 className="font-display text-2xl font-extrabold text-white">With TutorUG</h3>
            </div>
            <ul className="flex flex-col gap-3">
              {after.map((item, i) => (
                <li key={i} className="flex items-start gap-3 rounded-xl border border-volt-400/10 bg-volt-400/[0.04] px-3 py-2.5">
                  <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-volt-400/20">
                    <Check className="h-3 w-3 text-volt-400" aria-hidden="true" />
                  </span>
                  <span className="text-white/85">{item}</span>
                </li>
              ))}
            </ul>
            <Link to="/register" className={cn(BTN_PRIMARY, 'mt-8 px-6 py-3 text-sm')}>
              Join for free <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Editorial image break ── */
function EditorialBreak() {
  const { ref, visible } = useFadeIn<HTMLElement>();
  return (
    <section className="container-page">
      <figure ref={ref} className={cn('relative overflow-hidden rounded-[2rem] border border-white/10 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.9)]', fade(visible))}>
        <img
          src={asset('/img/students-learning.jpg')}
          alt="Students learning together"
          width={1600}
          height={1067}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(3,4,7,0.95) 0%, rgba(3,4,7,0.7) 50%, rgba(21,88,201,0.45) 100%)' }} />
        <div className="relative flex min-h-[380px] items-center px-6 py-16 sm:px-12 lg:px-16">
          <div className="max-w-2xl">
            <span className="icon-tile icon-tile-volt mb-6 h-12 w-12"><Quote className="h-6 w-6" aria-hidden="true" /></span>
            <p className="eyebrow mb-4">The TutorUG difference</p>
            <blockquote className="font-display text-3xl font-extrabold leading-tight text-white sm:text-4xl lg:text-5xl">
              "The best person to explain a course unit is someone who just passed it."
            </blockquote>
            <figcaption className="mt-6 text-lg text-white/65">
              That's the idea behind TutorUG — peer knowledge, delivered affordably, paid securely.
            </figcaption>
            <div className="mt-8 flex items-center gap-4">
              <div className="h-px flex-1 bg-gradient-to-r from-volt-400/50 to-transparent" />
              <span className="text-sm font-bold text-volt-400">TutorUG · Uganda</span>
            </div>
          </div>
        </div>
      </figure>
    </section>
  );
}

/* ── Featured tutors ── */
function FeaturedTutors({
  tutors,
  loading,
  error,
  onRetry,
}: {
  tutors: TutorSummary[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const { ref, visible } = useFadeIn();
  return (
    <section className="py-20 sm:py-24">
      <div className="container-page">
        <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
          <SectionHeading align="left" eyebrow="Top rated this semester" title="Meet your" accent="tutors" sub="Students who sat your exact course units — and aced them." />
          <div className="hidden sm:block">
            <Link to="/tutors" className={cn(BTN_GHOST, 'px-5 py-3 text-sm')}>
              View all tutors <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div ref={ref} className={cn('grid gap-6 md:grid-cols-3', fade(visible))}>
          {loading && Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="glass overflow-hidden !rounded-3xl" aria-hidden="true">
              <div className="shimmer h-28" />
              <div className="space-y-3 p-6">
                <div className="shimmer -mt-14 h-20 w-20 rounded-2xl" />
                <div className="shimmer h-5 w-2/3 rounded-lg" />
                <div className="shimmer h-4 w-1/3 rounded-lg" />
                <div className="shimmer h-10 w-full rounded-xl" />
              </div>
            </div>
          ))}

          {!loading && error && (
            <div className="glass flex flex-col items-center !rounded-3xl p-10 text-center md:col-span-3">
              <span className="icon-tile icon-tile-amber h-12 w-12"><Users className="h-6 w-6" aria-hidden="true" /></span>
              <p className="mt-4 font-bold text-white">We could not load tutor profiles.</p>
              <p className="mt-1 text-sm text-white/55">{error}</p>
              <button type="button" onClick={onRetry} className={cn(BTN_PRIMARY, 'mt-5 px-5 py-2.5 text-sm')}>
                Try again
              </button>
            </div>
          )}

          {!loading && !error && tutors.length === 0 && (
            <div className="glass flex flex-col items-center !rounded-3xl p-10 text-center md:col-span-3">
              <span className="icon-tile icon-tile-cobalt h-12 w-12"><GraduationCap className="h-6 w-6" aria-hidden="true" /></span>
              <p className="mt-4 font-bold text-white">No tutor profiles are listed yet.</p>
              <p className="mt-1 text-sm text-white/55">Check back soon or browse the tutor directory.</p>
            </div>
          )}

          {!loading && !error && tutors.map((tutor, i) => (
            <article key={tutor.id} className="glass glass-hover group flex flex-col overflow-hidden !rounded-3xl" style={{ transitionDelay: `${i * 60}ms` }}>
              <div className="relative h-28 overflow-hidden bg-gradient-to-br from-cobalt-500/50 via-cobalt-700/30 to-transparent">
                <div className="bg-dot-grid absolute inset-0 opacity-40 [mask-image:linear-gradient(180deg,black,transparent)]" />
                <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-volt-400/15 blur-2xl" />
                {tutor.rating != null && (
                  <div className="absolute right-4 top-4 flex items-center gap-1 rounded-full border border-volt-400/30 bg-night-950/70 px-3 py-1 backdrop-blur">
                    <Star className="h-3.5 w-3.5 fill-current text-volt-400" aria-hidden="true" />
                    <span className="num text-xs font-bold text-volt-400">{tutor.rating.toFixed(1)}</span>
                    <span className="sr-only">average rating</span>
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col px-6 pb-6">
                <span className="-mt-12 inline-flex w-fit rounded-[1.35rem] bg-[#0d1526] p-1 shadow-[0_12px_30px_-12px_rgba(0,0,0,0.9)]">
                  <Avatar name={tutor.fullName} src={tutor.avatarUrl} size="xl" className="!h-20 !w-20 rounded-2xl text-xl" />
                </span>
                <Link to={`/tutors/${tutor.id}`} className="mt-4 font-display text-xl font-extrabold text-white transition hover:text-volt-400">{tutor.fullName}</Link>
                <p className="mt-0.5 text-sm text-white/55">{tutor.location ?? 'Location not specified'}</p>
                {tutor.subjects.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {tutor.subjects.slice(0, 3).map((subject) => (
                      <span key={subject} className="tag">{subject}</span>
                    ))}
                  </div>
                )}
                <div className="mt-auto pt-5">
                  <div className="divider-glow mb-4" />
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="num font-display text-lg font-extrabold text-white">{formatRate(tutor.hourlyRate)}</p>
                      <p className="text-xs text-white/50">{tutor.sessionCount} session{tutor.sessionCount === 1 ? '' : 's'} · {tutor.reviewCount} review{tutor.reviewCount === 1 ? '' : 's'}</p>
                    </div>
                    <Link to={`/tutors/${tutor.id}`} className={cn(BTN_PRIMARY, 'px-4 py-2.5 text-sm')} aria-label={`View ${tutor.fullName}`}>View <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
        <div className="mt-8 text-center sm:hidden">
          <Link to="/tutors" className={cn(BTN_GHOST, 'px-6 py-3 text-sm')}>
            View all tutors <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ── Testimonials ── */
const TESTIMONIALS = [
  { name: 'Nakato Aisha', uni: 'Makerere University · BBA Yr 2', subject: 'Calculus', rating: 5, photo: asset('/img/student-aisha.jpg'), photoSize: [900, 1350], text: "I was failing Calculus and couldn't afford a private tutor. On TutorUG I found a Makerere Yr 4 student who sat the same MAT 1101 exam. Three sessions at UGX 10,000 each and I passed. Best money I ever spent." },
  { name: 'Ssemwogerere Brian', uni: 'Kyambogo University · BIT Yr 3', subject: 'Database Systems', rating: 5, photo: asset('/img/student-brian.jpg'), photoSize: [900, 600], text: "I was about to fail Database Systems until I found a tutor who had taken the same unit the year before. We worked through past papers together, and the fee stayed in escrow until the session was done." },
  { name: 'Akello Patience', uni: 'UCU · BSc Nursing Yr 2', subject: 'Organic Chemistry', rating: 5, photo: asset('/img/student-patience.jpg'), photoSize: [900, 600], text: "CHE 1201 was going to make me repeat the year. My TutorUG tutor had done the same course at UCU the year before — she knew exactly which questions Ssekandi sets. Two sessions and I was sorted." },
];

function Testimonials() {
  const { ref, visible } = useFadeIn();
  return (
    <section className="relative border-y border-white/[0.05] bg-[#080c18]/70 py-20 sm:py-24">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(36rem_18rem_at_80%_100%,rgba(212,255,36,0.06),transparent_70%)]" />
      <div className="container-page relative">
        <SectionHeading eyebrow="Student stories" title="Real students," accent="real results" sub="From students and tutors across Uganda" />
        <div ref={ref} className={cn('mt-14 grid gap-6 md:grid-cols-3', fade(visible))}>
          {TESTIMONIALS.map((t, i) => (
            <figure key={i} className={cn('glass glass-hover group relative flex flex-col overflow-hidden !rounded-3xl', i === 1 && 'md:-translate-y-4')}>
              <div className="relative h-44 overflow-hidden">
                <img src={t.photo} alt={t.name} width={t.photoSize[0]} height={t.photoSize[1]} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526] via-[#0d1526]/30 to-transparent" />
                <span className="tag absolute bottom-3 left-4 !border-volt-400/30 !bg-night-950/70 !text-volt-300 backdrop-blur">{t.subject}</span>
              </div>
              <div className="flex flex-1 flex-col p-6 sm:p-7">
                <div className="flex gap-0.5 text-volt-400" aria-label={`${t.rating} out of 5 stars`} role="img">
                  {Array.from({ length: t.rating }).map((_, s) => <Star key={s} className="h-4 w-4 fill-current" aria-hidden="true" />)}
                </div>
                <blockquote className="mt-4 flex-1 text-[15px] leading-relaxed text-white/80">"{t.text}"</blockquote>
                <figcaption className="mt-6 flex items-center gap-3 border-t border-white/[0.07] pt-5">
                  <Avatar name={t.name} src={t.photo} size="sm" />
                  <div>
                    <p className="font-bold text-white">{t.name}</p>
                    <p className="text-xs text-white/55">{t.uni}</p>
                  </div>
                  <Quote className="ml-auto h-6 w-6 text-volt-400/40" aria-hidden="true" />
                </figcaption>
              </div>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Become a tutor ── */
function BecomeTutor() {
  const { ref, visible } = useFadeIn();
  const perks = [
    { icon: Wallet, label: 'Set your rate', desc: 'You decide what you charge', tint: 'icon-tile-volt' },
    { icon: CalendarDays, label: 'Flexible schedule', desc: 'Teach on your timetable', tint: 'icon-tile-cobalt' },
    { icon: Smartphone, label: 'Mobile money', desc: 'MTN MoMo or Airtel Money', tint: 'icon-tile-emerald' },
    { icon: Star, label: 'Build reputation', desc: 'Reviews attract more students', tint: 'icon-tile-amber' },
  ];
  return (
    <section id="become-tutor" className="scroll-mt-20 py-20 sm:py-24">
      <div className="container-page">
        <div ref={ref} className={cn('hero-panel !rounded-[2rem] p-6 sm:p-10 lg:p-14', fade(visible))}>
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-volt-400/30 bg-night-950/30 px-4 py-1.5 backdrop-blur">
                <Sparkles className="h-4 w-4 text-volt-400" aria-hidden="true" />
                <span className="text-sm font-bold text-volt-300">For students who know their stuff</span>
              </div>
              <h2 className="mt-5 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                Turn your knowledge<br />into <span className="text-volt-400">income</span>
              </h2>
              <p className="mt-5 text-lg leading-relaxed text-white/80">
                If you've aced a course unit, you can help others and earn money doing it. Set your own rate, choose your schedule, get paid via mobile money.
              </p>
              <ul className="mt-8 grid gap-3 sm:grid-cols-2">
                {perks.map((item) => (
                  <li key={item.label} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-night-950/30 p-3.5 backdrop-blur">
                    <span className={cn('icon-tile h-10 w-10', item.tint)}><item.icon className="h-5 w-5" aria-hidden="true" /></span>
                    <div>
                      <p className="text-sm font-bold text-white">{item.label}</p>
                      <p className="text-xs text-white/65">{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <Link to="/register?role=TUTOR" className={cn(BTN_PRIMARY, 'mt-8 px-8 py-4 text-lg')}>
                Become a tutor <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </div>
            <div className="relative">
              <div className="relative overflow-hidden rounded-3xl border border-white/15 shadow-2xl">
                <img src={asset('/img/library-study.jpg')} alt="Students studying in a university library" width={1400} height={933} loading="lazy" decoding="async" className="h-[300px] w-full object-cover sm:h-[420px]" />
                <div className="absolute inset-0 bg-gradient-to-t from-night-950/80 via-transparent to-transparent" />
              </div>
              <div className="glass absolute -bottom-5 left-4 right-4 !rounded-2xl p-4 sm:left-auto sm:right-6 sm:w-72">
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">Earnings released</p>
                <div className="mt-1 flex items-end justify-between gap-3">
                  <p className="num font-display text-2xl font-extrabold text-volt-400">+UGX {(10000 - Math.round((10000 * PLATFORM_FEE_PERCENT) / 100)).toLocaleString()}</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-bold text-emerald-300"><Check className="h-3 w-3" aria-hidden="true" />Completed</span>
                </div>
                <p className="mt-1 text-xs text-white/55">Session confirmed · sent to your wallet</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Pricing & fees ── */
function Pricing() {
  const { ref, visible } = useFadeIn();
  const tutorExample = 10 * 10000;
  const tutorFee = Math.round((tutorExample * PLATFORM_FEE_PERCENT) / 100);
  const tutorKeeps = tutorExample - tutorFee;
  const keepPct = 100 - PLATFORM_FEE_PERCENT;
  return (
    <section id="pricing" className="relative scroll-mt-20 py-20 sm:py-24">
      <div className="container-page">
        <SectionHeading
          eyebrow="Transparent pricing"
          title="No surprises,"
          accent="ever"
          sub="Joining is free. You only pay for the sessions you book — and your money is protected until the session is done."
        />
        <div ref={ref} className={cn('mt-14 grid gap-6 lg:grid-cols-2', fade(visible))}>
          {/* Student */}
          <div className="glass flex flex-col !rounded-3xl p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="icon-tile icon-tile-cobalt h-12 w-12"><Search className="h-6 w-6" aria-hidden="true" /></span>
                <div>
                  <h3 className="font-display text-2xl font-extrabold text-white">For students</h3>
                  <p className="text-sm text-cobalt-200">Free to join · pay per session</p>
                </div>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-baseline gap-x-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-5 py-4">
              <span className="num whitespace-nowrap font-display text-4xl font-extrabold text-white">UGX 0</span>
              <span className="text-sm text-white/55">to join · then pay per session</span>
            </div>
            <ul className="mt-6 flex flex-col gap-3.5">
              {[
                'No subscription and no joining fee — creating an account is free.',
                'Your tutor sets the rate. Most sessions cost UGX 2,000–20,000.',
                'Prefer a bundle? Agree one price for a whole course unit or your full semester.',
                'Top up your wallet with MTN MoMo or Airtel Money.',
                'The session fee is held in escrow by TutorUG until the session is done.',
                'Full refund to your wallet if the tutor declines or either side cancels.',
              ].map((item, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-cobalt-400/25">
                    <Check className="h-3 w-3 text-cobalt-200" aria-hidden="true" />
                  </span>
                  <span className="text-white/80">{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-8">
              <Link to="/tutors" className={cn(BTN_GHOST, 'w-full px-6 py-3.5 text-sm')}>
                Find a tutor <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
          {/* Tutor */}
          <div className="glass-strong ring-gradient flex flex-col !rounded-3xl p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <span className="icon-tile icon-tile-volt h-12 w-12"><Wallet className="h-6 w-6" aria-hidden="true" /></span>
              <div>
                <h3 className="font-display text-2xl font-extrabold text-white">For tutors</h3>
                <p className="text-sm text-volt-300">You set your rate · {PLATFORM_FEE_PERCENT}% service fee</p>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-baseline gap-x-2 rounded-2xl border border-volt-400/15 bg-volt-400/[0.05] px-5 py-4">
              <span className="num font-display text-4xl font-extrabold text-volt-400">{keepPct}%</span>
              <span className="text-sm text-white/65">of every completed session is yours</span>
            </div>
            <ul className="mt-6 flex flex-col gap-3.5">
              {[
                'Choose your own rate, subjects and weekly availability.',
                'Charge per session, or set a package price for a whole course unit or semester.',
                `TutorUG keeps a ${PLATFORM_FEE_PERCENT}% service fee from each completed session — nothing else.`,
                'You are paid only after the session is completed and confirmed.',
                'Withdraw your earnings straight to MTN MoMo or Airtel Money.',
                'Every completed session builds your reviews and reputation.',
              ].map((item, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-volt-400/20">
                    <Check className="h-3 w-3 text-volt-400" aria-hidden="true" />
                  </span>
                  <span className="text-white/80">{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8 rounded-2xl border border-white/10 bg-night-950/50 p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-white/55">Example earnings</p>
              <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`You keep ${keepPct}%, TutorUG fee ${PLATFORM_FEE_PERCENT}%`}>
                <div className="h-full bg-gradient-to-r from-volt-500 to-volt-300" style={{ width: `${keepPct}%` }} />
                <div className="h-full bg-rose-400/70" style={{ width: `${PLATFORM_FEE_PERCENT}%` }} />
              </div>
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-white/65">10 sessions at UGX 10,000 gross</dt>
                  <dd className="num whitespace-nowrap font-bold text-white">UGX {tutorExample.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-white/65">TutorUG fee ({PLATFORM_FEE_PERCENT}%)</dt>
                  <dd className="num whitespace-nowrap font-bold text-rose-300">−UGX {tutorFee.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-white/10 pt-2">
                  <dt className="font-bold text-white">You keep</dt>
                  <dd className="num whitespace-nowrap font-display text-lg font-extrabold text-volt-400">UGX {tutorKeeps.toLocaleString()}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
        <div className="mt-16">
          <div className="mx-auto max-w-2xl text-center">
            <h3 className="font-display text-2xl font-extrabold text-white sm:text-3xl">Pick the way that suits you</h3>
            <p className="mt-3 text-sm leading-relaxed text-white/60">
              Sessions are priced per session by default — but you and your tutor can agree a single
              price for a whole course unit or your entire semester.
            </p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              { icon: Clock, title: 'Per session', range: 'UGX 2,000 – 20,000', body: 'Pay as you go. Most sessions fall in this range.', tint: 'icon-tile-cobalt', note: 'Default' },
              { icon: BookOpen, title: 'Per course unit', range: 'UGX 30,000 – 80,000', body: 'One price for every session in a single course unit.', tint: 'icon-tile-violet', note: 'Bundle' },
              { icon: CalendarDays, title: 'Per semester', range: 'UGX 150,000 – 400,000', body: 'Cover several course units for the whole term.', tint: 'icon-tile-emerald', note: 'Bundle' },
            ].map((format) => (
              <div key={format.title} className="glass glass-hover flex flex-col p-6">
                <div className="flex items-center justify-between">
                  <span className={cn('icon-tile', format.tint)}><format.icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white/55">{format.note}</span>
                </div>
                <p className="mt-4 font-bold text-white">{format.title}</p>
                <p className="num mt-1 font-display text-xl font-extrabold text-volt-400">{format.range}</p>
                <p className="mt-2 text-sm text-white/60">{format.body}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 text-center text-xs text-white/50">
            Indicative ranges — your tutor sets the final price, and can go beyond these for specialist or exam-focused work.
          </p>
        </div>
        <p className="mt-6 text-center text-sm text-white/55">
          Read the full <Link to="/refund-policy" className="font-semibold text-volt-400 underline underline-offset-4">Refund &amp; Cancellation Policy</Link>.
        </p>
      </div>
    </section>
  );
}

/* ── FAQ ── */
function Faq() {
  const { ref, visible } = useFadeIn();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="relative scroll-mt-20 border-t border-white/[0.05] bg-[#080c18]/70 py-20 sm:py-24">
      <div className="container-page">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="eyebrow">Got questions?</p>
            <h2 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              Frequently asked <span className="text-gradient">questions</span>
            </h2>
            <p className="mt-4 text-lg text-white/60">Everything you need to know before your first session</p>
            <div className="glass-strong mt-8 hidden p-6 lg:block">
              <span className="icon-tile icon-tile-volt"><Mail className="h-5 w-5" aria-hidden="true" /></span>
              <p className="mt-4 font-display text-lg font-extrabold text-white">Talk to a real person</p>
              <p className="mt-1 text-sm text-white/60">Our support team answers questions about payments, sessions and accounts.</p>
            </div>
          </div>
          <div ref={ref} className={fade(visible)}>
            <div className="flex flex-col gap-3">
              {FAQS.map((item, i) => {
                const isOpen = open === i;
                return (
                  <div key={i} className={cn('glass overflow-hidden !rounded-2xl transition-colors', isOpen && '!border-volt-400/30 !bg-[rgba(21,88,201,0.14)]')}>
                    <h3>
                      <button
                        type="button"
                        id={`faq-q-${i}`}
                        onClick={() => setOpen(isOpen ? null : i)}
                        aria-expanded={isOpen}
                        aria-controls={`faq-a-${i}`}
                        className="flex min-h-14 w-full items-center gap-4 px-5 py-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-volt-400 sm:px-6"
                      >
                        <span className={cn('num grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-bold transition', isOpen ? 'bg-volt-400 text-night-950' : 'bg-white/[0.06] text-white/60')}>
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span className="flex-1 font-bold text-white">{item.q}</span>
                        <ChevronDown className={cn('h-5 w-5 flex-shrink-0 text-volt-400 transition-transform duration-200', isOpen && 'rotate-180')} aria-hidden="true" />
                      </button>
                    </h3>
                    {isOpen && (
                      <p id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`} className="px-5 pb-5 pl-[4.25rem] text-sm leading-relaxed text-white/70 sm:px-6 sm:pl-[4.5rem]">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="glass mt-6 flex flex-col items-center justify-between gap-4 p-5 sm:flex-row">
              <div className="flex items-center gap-3">
                <span className="icon-tile icon-tile-cobalt h-10 w-10"><MessageCircle className="h-5 w-5" aria-hidden="true" /></span>
                <p className="text-sm font-semibold text-white/80">Still have a question?</p>
              </div>
              <Link to="/contact" className={cn(BTN_PRIMARY, 'px-5 py-2.5 text-sm')}>
                <MessageCircle className="h-4 w-4" aria-hidden="true" /> Contact support
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── CTA ── */
function CTA() {
  const { ref, visible } = useFadeIn();
  return (
    <section className="py-20 sm:py-28">
      <div className="container-page">
        <div ref={ref} className={cn('hero-panel !rounded-[2rem] px-6 py-16 text-center sm:px-16 sm:py-20', fade(visible))}>
          <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-[36rem] max-w-full -translate-x-1/2 rounded-full bg-volt-400/20 blur-3xl" />
          <div className="relative">
            <div className="mx-auto mb-8 flex w-fit -space-x-3">
              {['/img/tutor-1.jpg', '/img/tutor-2.jpg', '/img/student-patience.jpg', '/img/tutor-3.jpg', '/img/student-aisha.jpg'].map((src) => (
                <img key={src} src={asset(src)} alt="" aria-hidden="true" loading="lazy" decoding="async" width={52} height={52} className="h-12 w-12 rounded-full object-cover ring-4 ring-cobalt-700 sm:h-14 sm:w-14" />
              ))}
            </div>
            <h2 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">Ready to learn or earn?</h2>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-white/80 sm:text-xl">Join Uganda's university peer-to-peer community. Students helping students succeed.</p>
            <div className="mt-10 flex flex-col items-stretch justify-center gap-4 sm:flex-row sm:items-center">
              <Link to="/tutors" className={cn(BTN_PRIMARY, 'px-10 py-4 text-lg')}>
                Find a tutor <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
              <Link to="/register?role=TUTOR" className={cn(BTN_GHOST, 'border-white/30 px-10 py-4 text-lg hover:bg-white/10')}>
                Start earning <Wallet className="h-5 w-5" aria-hidden="true" />
              </Link>
            </div>
            <p className="mt-8 inline-flex items-center gap-2 text-sm text-white/70">
              <Shield className="h-4 w-4 text-volt-400" aria-hidden="true" /> Free to join · Escrow-protected payments
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Footer ── */
const FOOTER_LINK = 'text-sm text-white/60 transition hover:text-volt-400 focus-visible:outline-2 focus-visible:outline-volt-400 rounded';
function Footer() {
  const { user, status } = useAuth();
  const isSignedIn = status === 'authenticated' && !!user;
  const dashboardPath = homePathFor(user?.role);
  return (
    <footer className="relative overflow-hidden border-t border-white/[0.06] bg-[#04060b]">
      <div className="divider-glow absolute inset-x-0 top-0" />
      <div className="pointer-events-none absolute -bottom-40 left-1/2 h-80 w-[60rem] max-w-full -translate-x-1/2 rounded-full bg-cobalt-500/10 blur-3xl" />
      <div className="container-page relative py-16">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr_1fr]">
          <div className="flex flex-col gap-5">
            <Logo />
            <p className="max-w-xs text-sm leading-relaxed text-white/60">Uganda's peer-to-peer tutoring marketplace. Any student can teach. Any student can learn.</p>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/25 bg-amber-300/10 px-3 py-1.5 text-xs font-bold text-amber-200"><Smartphone className="h-3.5 w-3.5" aria-hidden="true" />MTN MoMo</span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300/25 bg-rose-300/10 px-3 py-1.5 text-xs font-bold text-rose-200"><Smartphone className="h-3.5 w-3.5" aria-hidden="true" />Airtel Money</span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-volt-400/25 bg-volt-400/10 px-3 py-1.5 text-xs font-bold text-volt-300"><Shield className="h-3.5 w-3.5" aria-hidden="true" />Escrow</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-8">
            <div>
              <p className="mb-4 text-xs font-bold uppercase tracking-widest text-white">Platform</p>
              <ul className="flex flex-col gap-3">
                <li><Link to="/tutors" className={FOOTER_LINK}>Find tutors</Link></li>
                <li><a href="#how-it-works" className={FOOTER_LINK}>How it works</a></li>
                <li><a href="#pricing" className={FOOTER_LINK}>Pricing</a></li>
                <li><a href="#become-tutor" className={FOOTER_LINK}>Become a tutor</a></li>
                <li><Link to="/tutors" className={FOOTER_LINK}>Browse subjects</Link></li>
              </ul>
            </div>
            <div>
              <p className="mb-4 text-xs font-bold uppercase tracking-widest text-white">Account</p>
              <ul className="flex flex-col gap-3">
                <li><Link to={isSignedIn ? dashboardPath : '/login'} className={FOOTER_LINK}>{isSignedIn ? 'Dashboard' : 'Log in'}</Link></li>
                <li><Link to="/register" className={FOOTER_LINK}>Sign up</Link></li>
                <li><Link to="/register?role=TUTOR" className={FOOTER_LINK}>Tutor sign up</Link></li>
                <li><Link to="/forgot-password" className={FOOTER_LINK}>Forgot password</Link></li>
              </ul>
            </div>
          </div>
          <div className="glass-strong flex flex-col gap-4 p-6">
            <span className="icon-tile icon-tile-volt"><GraduationCap className="h-5 w-5" aria-hidden="true" /></span>
            <p className="font-display text-xl font-extrabold text-white">Start learning today</p>
            <p className="text-sm text-white/60">Find a fellow student who aced your course unit and book a session in minutes.</p>
            <Link to="/tutors" className={cn(BTN_PRIMARY, 'px-5 py-3 text-sm')}>
              Find a tutor <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link to="/register?role=TUTOR" className={cn(BTN_GHOST, 'px-5 py-3 text-sm')}>
              Become a tutor <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
      <div className="relative border-t border-white/[0.06]">
        <div className="container-page flex flex-col items-center justify-between gap-4 py-6 lg:flex-row">
          <p className="order-3 text-xs text-white/50 lg:order-1">© 2026 TutorUG. Built for Ugandan university students.</p>
          <nav aria-label="Legal" className="order-1 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 lg:order-2">
            <Link to="/terms" className="text-xs font-semibold text-white/60 transition hover:text-white">Terms of Service</Link>
            <Link to="/privacy" className="text-xs font-semibold text-white/60 transition hover:text-white">Privacy Policy</Link>
            <Link to="/refund-policy" className="text-xs font-semibold text-white/60 transition hover:text-white">Refund &amp; Cancellation</Link>
            <a href="#faq" className="text-xs font-semibold text-white/60 transition hover:text-white">FAQ</a>
            <Link to="/contact" className="text-xs font-semibold text-white/60 transition hover:text-white">Help &amp; support</Link>
          </nav>
          <div className="order-2 flex items-center gap-1.5 lg:order-3">
            <span className="h-2 w-2 rounded-full bg-volt-400 shadow-[0_0_10px_rgba(212,255,36,0.8)]" aria-hidden="true" />
            <span className="text-xs font-semibold text-volt-400">Escrow-protected payments</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ── Page ── */
export function LandingPage() {
  const tutorState = useAsyncData(() => services.tutors.list({ size: 200 }), []);
  const tutors = useMemo(() => tutorState.data?.content ?? [], [tutorState.data]);

  const stats = useMemo<TutorStats | null>(() => {
    if (!tutorState.data) return null;
    const rated = tutors.filter((tutor) => tutor.rating != null);
    return {
      tutorCount: tutorState.data.totalElements,
      sessionCount: tutors.reduce((sum, tutor) => sum + tutor.sessionCount, 0),
      reviewCount: tutors.reduce((sum, tutor) => sum + tutor.reviewCount, 0),
      averageRating: rated.length
        ? rated.reduce((sum, tutor) => sum + (tutor.rating ?? 0), 0) / rated.length
        : null,
    };
  }, [tutorState.data, tutors]);

  return (
    <div className="app-ambient min-h-screen overflow-x-clip bg-[#05070d]">
      <Navbar />
      <main>
        <Hero />
        <Marquee />
        <StatsBar stats={stats} loading={tutorState.loading} error={!!tutorState.error} />
        <UniversitiesStrip />
        <HowItWorks />
        <Pricing />
        <BeforeAfter />
        <EditorialBreak />
        <FeaturedTutors
          tutors={tutors.slice(0, 3)}
          loading={tutorState.loading}
          error={tutorState.error?.message ?? null}
          onRetry={tutorState.reload}
        />
        <Testimonials />
        <BecomeTutor />
        <Faq />
        <CTA />
      </main>
      <Footer />
    </div>
  );
}
