import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Clock, KeyRound, Mail, MessageCircle,
  ShieldCheck, Wallet,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { SUPPORT_EMAIL } from '@/content/legal';
import { asset } from '@/utils/asset';

const TOPICS = [
  {
    icon: Wallet,
    tile: 'icon-tile-volt',
    title: 'Payments & wallet',
    body: 'Top-ups, withdrawals, escrow and refunds.',
    to: '/refund-policy',
    cta: 'Read the refund policy',
  },
  {
    icon: BookOpen,
    tile: 'icon-tile-cobalt',
    title: 'Bookings & sessions',
    body: 'How to find a tutor, request a session and what happens next.',
    to: '/#faq',
    cta: 'Read the FAQ',
  },
  {
    icon: ShieldCheck,
    tile: 'icon-tile-emerald',
    title: 'Safety & trust',
    body: 'How escrow protects you and how we handle problems.',
    to: '/terms',
    cta: 'Read the terms',
  },
];

export function ContactPage() {
  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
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
          icon={MessageCircle}
          eyebrow="Contact"
          title="Help & support"
          description="We are a small team supporting students across Uganda. Reach us by email and we will get back to you."
        />

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          {/* Primary contact card */}
          <section aria-labelledby="contact-email-heading" className="glass-strong ring-gradient flex flex-col rounded-[1.5rem] p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <span className="icon-tile icon-tile-cobalt h-14 w-14 rounded-2xl">
                <Mail className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p id="contact-email-heading" className="eyebrow">Email support</p>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="mt-1.5 block break-all font-display text-2xl font-extrabold tracking-tight text-white transition hover:text-volt-400 sm:text-3xl"
                >
                  {SUPPORT_EMAIL}
                </a>
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-200">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  We usually reply within 1–2 working days.
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-amber-300/25 bg-[linear-gradient(135deg,rgba(251,191,36,0.12),rgba(251,191,36,0.03))] p-4 text-sm text-white/75">
              <p className="flex items-center gap-2 font-bold text-white">
                <AlertTriangle className="h-4 w-4 text-amber-300" aria-hidden="true" />
                To help us help you faster
              </p>
              <p className="mt-1.5 leading-relaxed">
                Include your account email and, if your question is about a booking or payment, the
                session date and the tutor&apos;s name. Never send your password or mobile-money PIN.
              </p>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:mt-auto sm:flex-row sm:items-center sm:pt-6">
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="btn-sheen inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-6 text-sm font-bold text-night-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_14px_32px_-12px_rgba(212,255,36,0.8)] transition hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                Email us
              </a>
              <Link
                to="/forgot-password"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-5 text-sm font-semibold text-white/85 transition hover:border-cobalt-400/70 hover:bg-[rgba(21,88,201,0.18)] hover:text-white"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                Locked out of your account?
              </Link>
            </div>
          </section>

          {/* Photo panel */}
          <div className="relative hidden min-h-[18rem] overflow-hidden rounded-[1.5rem] border border-white/10 lg:block">
            <img
              src={asset('/img/library-study.jpg')}
              alt="Students studying together in a university library"
              width={933}
              height={1400}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,4,7,0.1)_0%,rgba(3,4,7,0.35)_45%,rgba(7,10,18,0.95)_100%)]" />
            <div className="absolute inset-x-0 bottom-0 p-6">
              <div className="glass p-4">
                <p className="text-sm font-bold text-white">Supporting students across Uganda</p>
                <p className="mt-1 text-xs leading-relaxed text-white/60">
                  Questions about bookings, payments or your account — email us and we will get back to you.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12">
          <p className="eyebrow">Self-service</p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-white">Common topics</h2>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {TOPICS.map((topic) => (
            <Link
              key={topic.title}
              to={topic.to}
              className="glass glass-hover group flex flex-col p-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400"
            >
              <span className={`icon-tile ${topic.tile}`}>
                <topic.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-4 font-display text-lg font-bold text-white">{topic.title}</p>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-white/60">{topic.body}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-volt-400">
                {topic.cta}
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
