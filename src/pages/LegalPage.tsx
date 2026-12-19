import { Link } from 'react-router-dom';
import { ArrowLeft, CalendarClock, Check, FileText, Lock, Mail, ReceiptText, ScrollText } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { LEGAL_DOCUMENTS, SUPPORT_EMAIL } from '@/content/legal';
import type { LegalSlug } from '@/content/legal';
import { cn } from '@/utils/cn';

const RELATED: { slug: LegalSlug; label: string; to: string; icon: LucideIcon }[] = [
  { slug: 'terms', label: 'Terms of Service', to: '/terms', icon: ScrollText },
  { slug: 'privacy', label: 'Privacy Policy', to: '/privacy', icon: Lock },
  { slug: 'refunds', label: 'Refund & Cancellation', to: '/refund-policy', icon: ReceiptText },
];

/** Split "3. Student responsibilities" into its number and title. */
function splitHeading(heading: string): { num: string | null; text: string } {
  const match = /^(\d+)\.\s*(.*)$/.exec(heading);
  return match ? { num: match[1], text: match[2] } : { num: null, text: heading };
}

export function LegalPage({ doc }: { doc: LegalSlug }) {
  const document = LEGAL_DOCUMENTS[doc];

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <Link
          to="/"
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-white/60 transition hover:text-volt-400"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to home
        </Link>

        <PageHeader
          className="mt-4"
          variant="hero"
          icon={FileText}
          eyebrow="Legal"
          title={document.title}
          description={
            <>
              <p>{document.summary}</p>
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white/80">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                Last updated {document.updated}
              </p>
            </>
          }
        />

        <div className="mt-8 grid gap-6 lg:grid-cols-[17rem_1fr] lg:gap-8">
          {/* Sidebar: document switcher + table of contents */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <nav aria-label="Policies" className="glass p-2">
              <ul className="flex flex-col gap-1 sm:flex-row lg:flex-col">
                {RELATED.map((item) => {
                  const active = item.slug === doc;
                  return (
                    <li key={item.slug} className="sm:flex-1 lg:flex-none">
                      <Link
                        to={item.to}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition',
                          active
                            ? 'bg-gradient-to-b from-[rgba(95,143,255,0.35)] to-[rgba(21,88,201,0.22)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] ring-1 ring-[rgba(147,182,255,0.3)]'
                            : 'text-white/65 hover:bg-white/[0.05] hover:text-white',
                        )}
                      >
                        <item.icon className={cn('h-4 w-4 shrink-0', active ? 'text-volt-400' : 'text-white/45')} aria-hidden="true" />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <nav aria-label="On this page" className="glass mt-4 hidden p-5 lg:block">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/50">On this page</p>
              <ol className="mt-3 flex flex-col gap-0.5 border-l border-white/10">
                {document.sections.map((section, index) => {
                  const { text } = splitHeading(section.heading);
                  return (
                    <li key={section.heading}>
                      <a
                        href={`#section-${index + 1}`}
                        className="-ml-px block border-l-2 border-transparent py-1.5 pl-3 text-sm text-white/60 transition hover:border-volt-400 hover:text-white"
                      >
                        {text}
                      </a>
                    </li>
                  );
                })}
              </ol>
            </nav>
          </aside>

          {/* Document body */}
          <div className="min-w-0">
            <article className="glass p-6 sm:p-10">
              <div className="flex flex-col">
                {document.sections.map((section, index) => {
                  const { num, text } = splitHeading(section.heading);
                  return (
                    <section
                      key={section.heading}
                      id={`section-${index + 1}`}
                      className={cn('scroll-mt-24', index > 0 && 'mt-8 border-t border-white/[0.07] pt-8')}
                    >
                      <h2 className="flex items-center gap-3 font-display text-xl font-bold tracking-tight text-white">
                        {num ? (
                          <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[rgba(95,143,255,0.3)] bg-[rgba(21,88,201,0.2)] text-sm font-bold text-cobalt-200">
                            {num}
                            <span className="sr-only">.</span>
                          </span>
                        ) : null}
                        {text}
                      </h2>
                      {section.paragraphs?.map((paragraph, i) => (
                        <p key={i} className="mt-3 text-[0.95rem] leading-relaxed text-white/70">
                          {paragraph}
                        </p>
                      ))}
                      {section.bullets ? (
                        <ul className="mt-4 flex flex-col gap-2.5">
                          {section.bullets.map((bullet, i) => (
                            <li key={i} className="flex items-start gap-3 text-[0.95rem] leading-relaxed text-white/70">
                              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-volt-400/15 text-volt-400">
                                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                              </span>
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </section>
                  );
                })}
              </div>
            </article>

            <div className="glass-strong mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="flex items-center gap-4">
                <span className="icon-tile icon-tile-volt">
                  <Mail className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-bold text-white">Still have a question about this policy?</p>
                  <p className="text-sm text-white/60">{SUPPORT_EMAIL}</p>
                </div>
              </div>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="btn-sheen inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-5 text-sm font-bold text-night-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_10px_28px_-12px_rgba(212,255,36,0.75)] transition hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                Contact support
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
