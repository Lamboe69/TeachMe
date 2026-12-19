import { Link } from 'react-router-dom';
import { ShieldCheck, Smartphone } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Logo } from './Logo';
import { homePathFor } from '@/utils/rolePaths';

const CURRENT_YEAR = new Date().getFullYear();

const FOOTER_LINKS = [
  {
    title: 'Learn',
    links: [
      { label: 'Find a tutor', to: '/tutors' },
      { label: 'How it works', to: '/#how-it-works' },
      { label: 'Pricing & fees', to: '/#pricing' },
      { label: 'FAQ', to: '/#faq' },
    ],
  },
];

export function Footer() {
  const { user, status } = useAuth();
  const isAuthenticated = status === 'authenticated' && !!user;

  const accountLinks = isAuthenticated
    ? [
        {
          label: 'Dashboard',
          to: homePathFor(user?.role),
        },
        { label: 'My sessions', to: '/sessions' },
        { label: 'My profile', to: user?.role === 'TUTOR' ? '/tutor/profile/edit' : user?.role === 'ADMIN' ? '/admin' : '/student/profile' },
      ]
    : [
        { label: 'Create account', to: '/register' },
        { label: 'Log in', to: '/login' },
      ];

  return (
    <footer className="relative mt-auto overflow-hidden border-t border-white/[0.06] bg-[#04060b]">
      <div className="divider-glow absolute inset-x-0 top-0" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -bottom-40 left-1/2 h-72 w-[56rem] max-w-full -translate-x-1/2 rounded-full bg-cobalt-500/10 blur-3xl"
        aria-hidden="true"
      />
      <div className="container-page relative py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/60">
              Tutor UG is Uganda&apos;s peer-to-peer tutoring marketplace. University students help
              each other succeed — at transparent prices in shillings, protected by escrow.
            </p>
            <ul className="mt-5 flex flex-wrap gap-2" aria-label="Payments">
              <li className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/25 bg-amber-300/10 px-2.5 py-1 text-xs font-bold text-amber-200">
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                MTN MoMo
              </li>
              <li className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300/25 bg-rose-300/10 px-2.5 py-1 text-xs font-bold text-rose-200">
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                Airtel Money
              </li>
              <li className="inline-flex items-center gap-1.5 rounded-lg border border-volt-400/25 bg-volt-400/10 px-2.5 py-1 text-xs font-bold text-volt-300">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Escrow-protected
              </li>
            </ul>
          </div>

          {FOOTER_LINKS.map((group) => (
            <div key={group.title}>
              <h2 className="text-xs font-bold uppercase tracking-widest text-white">{group.title}</h2>
              <ul className="mt-4 space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      to={link.to}
                      className="rounded text-sm text-white/60 transition hover:text-volt-400 focus-visible:outline-2 focus-visible:outline-volt-400"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <h2 className="text-xs font-bold uppercase tracking-widest text-white">Account</h2>
            <ul className="mt-4 space-y-2.5">
              {accountLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.to}
                    className="rounded text-sm text-white/60 transition hover:text-volt-400 focus-visible:outline-2 focus-visible:outline-volt-400"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-white/[0.07] pt-6 text-xs text-white/50 sm:flex-row sm:items-center">
          <p>© {CURRENT_YEAR} TutorUG. Built for Ugandan university students.</p>
          <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link to="/terms" className="transition hover:text-white">Terms</Link>
            <Link to="/privacy" className="transition hover:text-white">Privacy</Link>
            <Link to="/refund-policy" className="transition hover:text-white">Refunds</Link>
            <Link to="/contact" className="transition hover:text-white">Help &amp; support</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
