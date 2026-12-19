import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BookOpenText, Calendar, ChevronDown, Heart, HelpCircle, LifeBuoy,
  MessageCircle, Search, Shield, Wallet, X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { FAQS, GLOSSARY, HOW_IT_WORKS } from '@/content/faq';
import { cn } from '@/utils/cn';

const STEP_ICONS = [Search, Calendar, Shield, Heart];
const STEP_TILES = ['icon-tile-cobalt', 'icon-tile-volt', 'icon-tile-amber', 'icon-tile-emerald'];
const QUICK_LINKS = [
  { to: '/tutors', label: 'Find a tutor', desc: 'Browse and book a session', icon: Search, tile: 'icon-tile-cobalt' },
  { to: '/sessions', label: 'My sessions', desc: 'Track and manage bookings', icon: Calendar, tile: 'icon-tile-violet' },
  { to: '/wallet', label: 'My wallet', desc: 'Top up and withdraw', icon: Wallet, tile: 'icon-tile-volt' },
  { to: '/contact', label: 'Contact support', desc: 'We are happy to help', icon: MessageCircle, tile: 'icon-tile-emerald' },
];
/** Shortcut searches; each one matches real FAQ / glossary text. */
const POPULAR = ['refund', 'escrow', 'review', 'wallet'];

function SectionTitle({ eyebrow, title, id }: { eyebrow: string; title: string; id?: string }) {
  return (
    <div className="mb-5">
      <p className="eyebrow">{eyebrow}</p>
      <h3 id={id} className="mt-2 font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
        {title}
      </h3>
    </div>
  );
}

export function HelpPage() {
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const faqs = q ? FAQS.filter((item) => `${item.q} ${item.a}`.toLowerCase().includes(q)) : FAQS;
  const glossary = q ? GLOSSARY.filter((item) => `${item.q} ${item.a}`.toLowerCase().includes(q)) : GLOSSARY;
  const noResults = q !== '' && faqs.length === 0 && glossary.length === 0;

  return (
    <AppShell title="Help">
      <div className="space-y-10">
        {/* Hero with search */}
        <section className="hero-panel px-6 py-8 sm:px-10 sm:py-12">
          <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto]">
            <div className="min-w-0">
              <p className="eyebrow">Support</p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-[2.6rem] sm:leading-tight">
                Help &amp; how it works
              </h2>
              <p className="mt-2 max-w-2xl text-white/75 sm:text-lg">
                The whole flow in one place — so you always know what happens next and why.
              </p>

              {/* Search */}
              <div className="relative mt-6 max-w-xl">
                <Search className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-white/60" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search help, e.g. refund, escrow, review…"
                  aria-label="Search help topics"
                  className="field-dark h-14 rounded-2xl border-white/20 bg-[rgba(3,4,7,0.55)] pl-12 pr-12 text-base shadow-[inset_0_1px_2px_rgba(0,0,0,0.5),0_18px_40px_-20px_rgba(0,0,0,0.8)] backdrop-blur [&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-white/55 transition hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-white/60">Popular:</span>
                {POPULAR.map((term) => (
                  <button
                    key={term}
                    type="button"
                    aria-pressed={q === term}
                    onClick={() => setQuery(q === term ? '' : term)}
                    className="chip min-h-9 border-white/20 bg-white/10 px-3 py-1 text-xs capitalize text-white/85"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
            <div className="hidden lg:block" aria-hidden="true">
              <div className="relative grid h-40 w-40 place-items-center">
                <div className="absolute inset-0 rounded-[2.5rem] bg-volt-400/10 blur-2xl" />
                <div className="relative grid h-32 w-32 rotate-6 place-items-center rounded-[2rem] border border-white/20 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] backdrop-blur">
                  <LifeBuoy className="h-14 w-14 -rotate-6 text-volt-400" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {noResults ? (
          <div className="glass flex flex-col items-center px-6 py-14 text-center">
            <span className="icon-tile icon-tile-cobalt h-16 w-16 rounded-2xl">
              <Search className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="mt-5 font-display text-lg font-bold text-white">No help topics match “{query.trim()}”</p>
            <p className="mt-1 text-sm text-white/60">Try another word, or contact support below.</p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mt-6 inline-flex h-11 items-center rounded-xl border border-white/15 bg-white/[0.04] px-6 text-sm font-semibold text-white transition hover:border-cobalt-400/70 hover:bg-[rgba(21,88,201,0.18)]"
            >
              Clear search
            </button>
          </div>
        ) : (
          <>
            {/* Quick links */}
            {!q && (
              <section aria-labelledby="help-jump">
                <SectionTitle eyebrow="Shortcuts" title="Jump to" id="help-jump" />
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {QUICK_LINKS.map((link) => (
                    <Link
                      key={link.to}
                      to={link.to}
                      className="glass glass-hover group flex items-center gap-4 p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400"
                    >
                      <span className={cn('icon-tile', link.tile)}>
                        <link.icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-white">{link.label}</span>
                        <span className="block text-xs text-white/55">{link.desc}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-white/35 transition group-hover:translate-x-0.5 group-hover:text-volt-400" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* How it works */}
            {!q && (
              <section aria-labelledby="help-how">
                <SectionTitle eyebrow="The flow" title="How TutorUG works" id="help-how" />
                <div className="relative">
                <div className="divider-glow pointer-events-none absolute inset-x-8 top-[2.85rem] hidden lg:block" aria-hidden="true" />
                <ol className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {HOW_IT_WORKS.map((step, index) => {
                    const Icon = STEP_ICONS[index] ?? Search;
                    return (
                      <li key={step.num} className="glass relative p-5">
                        <div className="mb-4 flex items-center justify-between">
                          <span className={cn('icon-tile h-12 w-12', STEP_TILES[index] ?? 'icon-tile-cobalt')}>
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <span className="num font-display text-4xl font-extrabold text-white/10">{step.num}</span>
                        </div>
                        <p className="font-display text-base font-bold text-white">{step.title}</p>
                        <p className="mt-1.5 text-sm leading-relaxed text-white/60">{step.desc}</p>
                      </li>
                    );
                  })}
                </ol>
                </div>
              </section>
            )}

            {/* FAQ */}
            {faqs.length > 0 && (
              <section aria-labelledby="help-faq">
                <SectionTitle
                  eyebrow={q ? `${faqs.length} result${faqs.length === 1 ? '' : 's'}` : 'Questions'}
                  title={q ? 'Matching questions' : 'Frequently asked questions'}
                  id="help-faq"
                />
                <div className="glass divide-y divide-white/[0.07] overflow-hidden p-1.5">
                  {faqs.map((item) => {
                    const isOpen = open === item.q;
                    return (
                      <div key={item.q} className={cn('rounded-2xl transition', isOpen && 'bg-[rgba(21,88,201,0.12)]')}>
                        <button
                          type="button"
                          onClick={() => setOpen(isOpen ? null : item.q)}
                          aria-expanded={isOpen}
                          className="flex w-full items-center gap-4 rounded-2xl px-4 py-4 text-left transition hover:bg-white/[0.03] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-volt-400 sm:px-5"
                        >
                          <HelpCircle className={cn('h-5 w-5 shrink-0 transition', isOpen ? 'text-volt-400' : 'text-cobalt-300')} aria-hidden="true" />
                          <span className="flex-1 font-semibold text-white">{item.q}</span>
                          <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition', isOpen ? 'border-volt-400/40 bg-volt-400/10' : 'border-white/10 bg-white/[0.03]')}>
                            <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', isOpen ? 'rotate-180 text-volt-400' : 'text-white/60')} aria-hidden="true" />
                          </span>
                        </button>
                        {isOpen && (
                          <p className="animate-rise px-4 pb-5 pl-[3.25rem] text-sm leading-relaxed text-white/70 sm:px-5 sm:pl-[3.5rem]">{item.a}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Glossary */}
            {glossary.length > 0 && (
              <section aria-labelledby="help-glossary">
                <SectionTitle eyebrow="Glossary" title="Words we use" id="help-glossary" />
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {glossary.map((item) => (
                    <div key={item.q} className="glass flex gap-4 p-5">
                      <span className="icon-tile icon-tile-cobalt h-9 w-9 rounded-lg">
                        <BookOpenText className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <dt className="font-display text-base font-bold text-volt-400">{item.q}</dt>
                        <dd className="mt-1 text-sm leading-relaxed text-white/60">{item.a}</dd>
                      </div>
                    </div>
                  ))}
                </dl>
              </section>
            )}
          </>
        )}

        {/* Contact band */}
        <div className="glass-strong ring-gradient flex flex-col items-center gap-5 rounded-[1.5rem] p-6 text-center sm:flex-row sm:p-8 sm:text-left">
          <span className="icon-tile icon-tile-volt h-14 w-14 rounded-2xl">
            <MessageCircle className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="flex-1">
            <p className="font-display text-lg font-bold text-white">Still stuck? We are happy to help.</p>
            <p className="mt-0.5 text-sm text-white/60">Email the TutorUG support team and we will get back to you.</p>
          </div>
          <Link
            to="/contact"
            className="btn-sheen inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-6 text-sm font-bold text-night-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_14px_32px_-12px_rgba(212,255,36,0.8)] transition hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> Contact support
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
