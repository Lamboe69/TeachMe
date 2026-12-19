import { Link } from 'react-router-dom';
import { ArrowRight, Compass, FileText, Home, LifeBuoy, Search } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';

const SUGGESTIONS: { to: string; label: string; desc: string; icon: LucideIcon; tile: string }[] = [
  { to: '/tutors', label: 'Find a tutor', desc: 'Browse peers by course unit', icon: Search, tile: 'icon-tile-cobalt' },
  { to: '/contact', label: 'Help & support', desc: 'Email the TutorUG team', icon: LifeBuoy, tile: 'icon-tile-volt' },
  { to: '/terms', label: 'Terms & policies', desc: 'Terms, privacy and refunds', icon: FileText, tile: 'icon-tile-violet' },
];

export function NotFoundPage() {
  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-12 sm:py-16">
      <div className="animate-rise w-full max-w-3xl">
        <div className="glass-strong relative overflow-hidden px-6 py-10 text-center sm:px-12 sm:py-14">
          {/* Oversized 404 watermark */}
          <p
            className="pointer-events-none absolute inset-x-0 -top-6 select-none font-display text-[9rem] font-extrabold leading-none tracking-tighter text-white/[0.04] sm:-top-10 sm:text-[14rem]"
            aria-hidden="true"
          >
            404
          </p>
          <div
            className="pointer-events-none absolute left-1/2 top-0 h-48 w-80 -translate-x-1/2 rounded-full bg-[rgba(95,143,255,0.3)] blur-[80px]"
            aria-hidden="true"
          />

          <div className="relative">
            <span className="icon-tile icon-tile-cobalt mx-auto h-16 w-16 rounded-2xl">
              <Compass className="h-7 w-7" aria-hidden="true" />
            </span>

            <p className="eyebrow mt-6 justify-center">404 error</p>
            <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              We could not find that page
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/65 sm:text-base">
              The link may be broken, or the page may have moved. Try searching for a tutor, or head
              back to the home page.
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <ButtonLink to="/" leftIcon={Home} size="lg">
                Back to home
              </ButtonLink>
              <ButtonLink to="/tutors" variant="outline" leftIcon={Search} size="lg">
                Browse tutors
              </ButtonLink>
            </div>
          </div>
        </div>

        <p className="mt-8 text-center text-xs font-bold uppercase tracking-[0.14em] text-white/50">
          Or try one of these
        </p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {SUGGESTIONS.map((item) => (
            <li key={item.to}>
              <Link
                to={item.to}
                className="glass glass-hover group flex h-full items-center gap-3 p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400"
              >
                <span className={`icon-tile ${item.tile} h-10 w-10 rounded-xl`}>
                  <item.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-white">{item.label}</span>
                  <span className="block text-xs text-white/55">{item.desc}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-white/40 transition group-hover:translate-x-0.5 group-hover:text-volt-400" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
