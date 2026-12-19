import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  MessageSquareQuote,
  Search,
  Shield,
  Sparkles,
  Star,
  Wallet,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useAuth } from '@/context/AuthContext';
import { services } from '@/services';
import { expandAvailabilitySlot, WEEK_DAYS } from '@/utils/availability';
import { firstName, formatDate, formatUGX } from '@/utils/format';
import type { AvailabilitySlot } from '@/types';

const PAGE_TITLE = 'Tutor profile';

function BackLink() {
  return (
    <Link
      to="/tutors"
      className="inline-flex min-h-10 items-center gap-2 rounded-xl text-sm font-semibold text-white/65 transition hover:text-volt-400"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      All tutors
    </Link>
  );
}

function SectionHeading({ eyebrow, title, aside }: { eyebrow: string; title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-1.5 font-display text-2xl font-bold text-white">{title}</h2>
      </div>
      {aside}
    </div>
  );
}

/**
 * Week-at-a-glance grid: one column per day, one row per bookable start time.
 * Filled cells are bookable; a per-day count sits under each day name.
 */
function AvailabilityGrid({ availability }: { availability: AvailabilitySlot[] }) {
  const byDay = WEEK_DAYS.map((day) => ({
    day,
    times: [...new Set(availability.filter((slot) => slot.day === day).flatMap(expandAvailabilitySlot))].sort(),
  }));
  const rows = [...new Set(byDay.flatMap((entry) => entry.times))].sort();
  const activeDays = byDay.filter((entry) => entry.times.length > 0).length;
  const totalSlots = byDay.reduce((sum, entry) => sum + entry.times.length, 0);

  return (
    <div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/5 bg-white/[0.03] px-4 py-3">
          <p className="num font-display text-xl font-bold text-white">{activeDays}<span className="text-sm text-white/50"> / 7</span></p>
          <p className="text-xs text-white/55">days a week</p>
        </div>
        <div className="rounded-xl border border-white/5 bg-white/[0.03] px-4 py-3">
          <p className="num font-display text-xl font-bold text-white">{totalSlots}</p>
          <p className="text-xs text-white/55">weekly start times</p>
        </div>
        {rows.length > 0 && (
          <div className="col-span-2 rounded-xl border border-white/5 bg-white/[0.03] px-4 py-3 sm:col-span-1">
            <p className="num font-display text-xl font-bold text-white">{rows[0]}–{rows[rows.length - 1]}</p>
            <p className="text-xs text-white/55">earliest to latest start</p>
          </div>
        )}
      </div>

      <div className="mt-5 overflow-x-auto rounded-2xl border border-white/5 bg-night-950/40 p-2 sm:p-3">
        <table className="w-full min-w-[19rem] border-separate border-spacing-1 text-center">
          <caption className="sr-only">Bookable start times by weekday</caption>
          <thead>
            <tr>
              <th scope="col" className="w-12 text-left text-[10px] font-semibold uppercase tracking-wider text-white/50 sm:w-16">
                <Clock className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">Start time</span>
              </th>
              {byDay.map(({ day, times }) => (
                <th key={day} scope="col" className="pb-1 align-bottom">
                  <abbr title={day} className={`block text-xs font-bold no-underline sm:text-sm ${times.length ? 'text-white' : 'text-white/50'}`}>
                    {day.slice(0, 3)}
                  </abbr>
                  <span className={`mt-0.5 block text-[10px] font-semibold ${times.length ? 'text-volt-300' : 'text-white/50'}`}>
                    {times.length ? <>{times.length}<span className="hidden sm:inline"> slots</span></> : 'Off'}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((time) => (
              <tr key={time}>
                <th scope="row" className="num pr-1 text-left text-[11px] font-semibold text-white/55 sm:text-xs">{time}</th>
                {byDay.map(({ day, times }) => {
                  const open = times.includes(time);
                  return (
                    <td key={day} className="p-0">
                      <span
                        className={`block h-6 rounded-md sm:h-7 ${
                          open
                            ? 'bg-gradient-to-b from-volt-300/90 to-volt-400/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
                            : 'border border-white/5 bg-white/[0.025]'
                        }`}
                        title={`${day} ${time}: ${open ? 'available' : 'unavailable'}`}
                      >
                        <span className="sr-only">{open ? 'Available' : 'Unavailable'}</span>
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-white/55">
        <p>Bookings are limited to these times. Times may be adjusted by the tutor.</p>
        <p className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-volt-400" aria-hidden="true" />Available</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-white/10 bg-white/[0.04]" aria-hidden="true" />Unavailable</span>
        </p>
      </div>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading tutor">
      <div className="shimmer h-5 w-24 rounded-md" />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <div className="glass h-64 p-8">
            <div className="flex items-center gap-5">
              <div className="shimmer h-24 w-24 rounded-full" />
              <div className="flex-1 space-y-3">
                <div className="shimmer h-7 w-1/2 rounded-md" />
                <div className="shimmer h-4 w-1/3 rounded-md" />
              </div>
            </div>
          </div>
          <div className="glass h-72" />
        </div>
        <div className="glass shimmer h-80" />
      </div>
    </div>
  );
}

export function TutorProfilePageNew() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user, status } = useAuth();
  const { data: tutor, error, loading } = useAsyncData(() => services.tutors.get(id), [id]);

  const isSignedIn = status === 'authenticated' && !!user;
  const isOwnProfile = !!user && !!tutor && user.id === tutor.id;

  if (loading) {
    return (
      <AppShell title={PAGE_TITLE}>
        <ProfileSkeleton />
      </AppShell>
    );
  }

  if (error || !tutor) {
    const notFound = error?.isNotFound ?? !tutor;
    return (
      <AppShell title={PAGE_TITLE}>
        <div className="glass mx-auto max-w-xl p-10 text-center">
          <span className="icon-tile icon-tile-cobalt mx-auto h-20 w-20 rounded-3xl">
            <Search className="h-9 w-9" aria-hidden="true" />
          </span>
          <h1 className="mt-6 font-display text-3xl font-extrabold text-white">
            {notFound ? 'Tutor not found' : 'We could not load this tutor'}
          </h1>
          <p className="mt-3 text-lg text-white/65">
            {notFound
              ? 'We could not find that tutor. They may no longer be on TutorUG.'
              : error?.message}
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              to="/tutors"
              className="btn-sheen inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-7 py-3 font-bold text-night-950 shadow-[0_10px_28px_-12px_rgba(212,255,36,0.8)] transition hover:-translate-y-px"
            >
              Browse tutors
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-7 py-3 font-bold text-white transition hover:border-cobalt-400/60 hover:bg-white/5"
            >
              Back home
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const hasAvailability = !!tutor.availability?.some((slot) => slot.enabled);
  const isTop = tutor.rating != null && tutor.rating >= 4.8;
  const ratingLabel = tutor.rating ? tutor.rating.toFixed(1) : '—';
  const ratingCounts = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: tutor.reviews.filter((review) => Math.round(review.rating) === stars).length,
  }));

  const stats = [
    { icon: Star, tile: 'icon-tile-amber', label: 'Rating', value: ratingLabel, sub: `${tutor.reviewCount} reviews` },
    { icon: BookOpen, tile: 'icon-tile-emerald', label: 'Sessions taught', value: String(tutor.sessionCount), sub: 'on TutorUG' },
    { icon: GraduationCap, tile: 'icon-tile-cobalt', label: 'Experience', value: tutor.yearsExperience ? `Year ${tutor.yearsExperience}` : '—', sub: tutor.yearsExperience ? 'student' : 'Not specified' },
    { icon: Wallet, tile: 'icon-tile-volt', label: 'Rate per session', value: formatUGX(tutor.hourlyRate), sub: 'per hour' },
  ];

  return (
    <AppShell title={PAGE_TITLE}>
      <div className="space-y-6">
        <BackLink />

        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="min-w-0 space-y-6">
            {/* Identity hero */}
            <section className="hero-panel p-6 sm:p-8">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                <div className="relative w-fit shrink-0">
                  <Avatar
                    name={tutor.fullName}
                    src={tutor.avatarUrl}
                    size="xl"
                    className="h-24 w-24 text-3xl ring-4 ring-white/15 sm:h-28 sm:w-28"
                  />
                  {isTop && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-volt-400 px-2 py-0.5 text-[10px] font-black tracking-wide text-night-950 shadow-[0_0_16px_rgba(212,255,36,0.5)]">
                      TOP
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white backdrop-blur">
                    <BadgeCheck className="h-4 w-4 text-volt-400" aria-hidden="true" />
                    Peer tutor
                  </span>
                  <h1 className="mt-3 break-words font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                    {tutor.fullName}
                    {tutor.verified ? (
                      <BadgeCheck
                        className="ml-2 inline-block h-7 w-7 -translate-y-0.5 align-middle text-cobalt-300"
                        aria-label="Verified tutor"
                        role="img"
                      />
                    ) : null}
                  </h1>
                  {tutor.featured ? (
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-volt-400/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-volt-300 ring-1 ring-volt-400/30">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Featured tutor
                    </span>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                      {ratingLabel}
                      <span className="font-normal text-white/70">({tutor.reviewCount} reviews)</span>
                    </span>
                    {tutor.location ? (
                      <span className="inline-flex items-center gap-1.5 text-white/75">
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                        {tutor.location}
                      </span>
                    ) : null}
                  </div>
                  {tutor.subjects.length > 0 && (
                    <ul className="mt-4 flex flex-wrap gap-2" aria-label="Course units">
                      {tutor.subjects.map((subject) => (
                        <li key={subject}>
                          <Link
                            to={`/tutors?subject=${encodeURIComponent(subject)}`}
                            className="inline-flex min-h-8 items-center rounded-full border border-white/20 bg-night-950/30 px-3 text-xs font-semibold text-white transition hover:border-volt-400/70 hover:text-volt-300"
                          >
                            {subject}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {tutor.assessedUnits?.length ? (
                    <p className="mt-4 flex items-start gap-1.5 text-sm font-medium text-emerald-300">
                      <BadgeCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>
                        Assessed by Tutor UG: {tutor.assessedUnits.map((u) => `${u.score}% in ${u.unit}`).join(', ')}
                        <span className="block text-xs font-normal text-white/60">A quiz on the lecture notes they teach from, separate from student ratings.</span>
                      </span>
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            {/* Stats */}
            <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              {stats.map((stat) => (
                <div key={stat.label} className="glass flex min-w-0 flex-col items-start gap-3 p-4 sm:flex-row sm:items-center">
                  <span className={`icon-tile ${stat.tile} h-10 w-10`}>
                    <stat.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-white/55">{stat.label}</dt>
                    <dd className="num break-words font-display text-base font-bold text-white sm:text-lg">{stat.value}</dd>
                    <dd className="truncate text-[11px] text-white/50">{stat.sub}</dd>
                  </div>
                </div>
              ))}
            </dl>

            <a
              href="#booking"
              className="glass-strong flex min-h-14 items-center justify-between gap-3 px-5 py-3 lg:hidden"
            >
              <span className="min-w-0">
                <span className="block text-xs text-white/60">Rate per session</span>
                <span className="num font-display text-lg font-extrabold text-white">{formatUGX(tutor.hourlyRate)}<span className="text-sm font-semibold text-white/55"> / hr</span></span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-volt-400 px-4 py-2 text-sm font-bold text-night-950">
                Booking options <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </a>

            {hasAvailability ? (
              <section className="glass p-5 sm:p-8">
                <SectionHeading
                  eyebrow="Schedule"
                  title="Weekly availability"
                  aside={
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-cobalt-400/30 bg-cobalt-500/15 px-3 py-1 text-xs font-semibold text-cobalt-200">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      East Africa Time
                    </span>
                  }
                />
                <AvailabilityGrid availability={tutor.availability ?? []} />
              </section>
            ) : null}

            <section className="glass p-5 sm:p-8">
              <SectionHeading eyebrow="Profile" title={`About ${firstName(tutor.fullName)}`} />
              {tutor.bio ? (
                <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-white/75">{tutor.bio}</p>
              ) : (
                <p className="mt-4 text-white/55">This tutor has not added a biography yet.</p>
              )}
            </section>

            <section className="glass p-5 sm:p-8">
              <SectionHeading eyebrow="What learners say" title={`Reviews (${tutor.reviewCount})`} />

              {tutor.reviews.length === 0 ? (
                <div className="mt-5 flex items-center gap-4 rounded-2xl border border-dashed border-white/10 p-5">
                  <span className="icon-tile icon-tile-cobalt">
                    <MessageSquareQuote className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="text-sm text-white/65">
                    No reviews yet. Be the first to share how your session went.
                  </p>
                </div>
              ) : (
                <>
                  <div className="mt-5 grid gap-5 rounded-2xl border border-white/5 bg-white/[0.03] p-5 sm:grid-cols-[auto_1fr] sm:items-center">
                    <div className="text-center sm:px-4">
                      <p className="num font-display text-5xl font-extrabold text-white">{ratingLabel}</p>
                      <div className="mt-1 flex justify-center gap-0.5" aria-hidden="true">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star key={n} className={`h-4 w-4 ${n <= Math.round(tutor.rating ?? 0) ? 'fill-amber-400 text-amber-400' : 'text-white/20'}`} />
                        ))}
                      </div>
                      <p className="mt-1 text-xs text-white/55">{tutor.reviewCount} reviews</p>
                    </div>
                    <ul className="space-y-1.5" aria-label="Rating breakdown">
                      {ratingCounts.map(({ stars, count }) => (
                        <li key={stars} className="flex items-center gap-3 text-xs">
                          <span className="num w-10 shrink-0 text-white/65">{stars} star</span>
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                            <span
                              className="block h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500"
                              style={{ width: `${tutor.reviews.length ? (count / tutor.reviews.length) * 100 : 0}%` }}
                            />
                          </span>
                          <span className="num w-5 shrink-0 text-right text-white/55">{count}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <ul className="mt-5 space-y-3">
                    {tutor.reviews.map((review) => (
                      <li key={review.id} className="rounded-2xl border border-white/5 bg-white/[0.02] p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <Avatar name={review.studentName ?? 'TutorUG learner'} size="sm" className="h-10 w-10" />
                            <div>
                              <p className="text-sm font-bold text-white">
                                {review.studentName ?? 'TutorUG learner'}
                              </p>
                              {review.createdAt && (
                                <p className="text-xs text-white/50">{formatDate(review.createdAt)}</p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-0.5" role="img" aria-label={`${review.rating} out of 5 stars`}>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`h-4 w-4 ${n <= review.rating ? 'fill-amber-400 text-amber-400' : 'text-white/20'}`}
                                aria-hidden="true"
                              />
                            ))}
                          </div>
                        </div>
                        {review.comment && (
                          <p className="mt-3 text-sm leading-relaxed text-white/70">“{review.comment}”</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          {/* Booking sidebar */}
          <aside id="booking" className="min-w-0 scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
            <div className="glass-strong ring-gradient p-6">
              <p className="text-sm font-medium text-white/65">Rate per session</p>
              <p className="mt-1 font-display text-3xl font-extrabold text-white">
                <span className="num">{formatUGX(tutor.hourlyRate)}</span>
                <span className="ml-1 text-base font-semibold text-white/55">/ hr</span>
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-volt-400/30 bg-volt-400/10 px-3 py-1 text-xs font-semibold text-volt-300">
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                Payment held in escrow
              </div>

              <ol className="mt-6 space-y-3">
                {[
                  'Request a time that suits you',
                  'Tutor confirms within 24 hours',
                  'Pay securely via MTN MoMo or Airtel Money',
                  'Funds released after your session',
                ].map((item, index) => (
                  <li key={item} className="flex items-start gap-3 text-sm text-white/75">
                    <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full border border-cobalt-400/40 bg-cobalt-500/20 text-xs font-bold text-cobalt-200">
                      {index + 1}
                    </span>
                    {item}
                  </li>
                ))}
              </ol>

              {isSignedIn && !isOwnProfile && (
                <button
                  type="button"
                  onClick={() => navigate(`/sessions/book/${tutor.id}`)}
                  className="btn-sheen mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-6 py-3.5 font-bold text-night-950 shadow-[0_14px_32px_-12px_rgba(212,255,36,0.8)] transition duration-200 hover:-translate-y-px focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-volt-400/40 active:translate-y-0"
                >
                  <CalendarClock className="h-5 w-5" aria-hidden="true" />
                  Pay & book this tutor
                </button>
              )}

              {!isSignedIn && (
                <div className="mt-6 space-y-2">
                  <Link
                    to="/login"
                    state={{ from: `/tutors/${tutor.id}` }}
                    className="btn-sheen flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-6 py-3.5 font-bold text-night-950 shadow-[0_14px_32px_-12px_rgba(212,255,36,0.8)] transition hover:-translate-y-px"
                  >
                    Log in to book
                  </Link>
                  <Link
                    to="/register"
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-6 py-3 font-bold text-white transition hover:border-volt-400/50 hover:bg-white/5"
                  >
                    Create a free account
                  </Link>
                </div>
              )}

              {isSignedIn && isOwnProfile && (
                <div className="mt-6 flex gap-3 rounded-xl border border-cobalt-400/30 bg-cobalt-500/15 p-4 text-sm text-white/80">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cobalt-200" aria-hidden="true" />
                  This is your public profile. Update your details or availability from your dashboard.
                </div>
              )}

              <p className="mt-4 flex items-start gap-2 rounded-xl bg-night-950/40 px-3 py-2.5 text-xs text-white/70">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-volt-400" aria-hidden="true" />
                Paying holds the session fee in escrow and unlocks chat with this tutor.
              </p>

              <div className="divider-glow my-5" />

              <div className="space-y-2.5 text-xs text-white/65">
                <p className="flex items-center gap-2">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                  Rated {ratingLabel} by {tutor.reviewCount} learner
                  {tutor.reviewCount === 1 ? '' : 's'}
                </p>
                <p className="flex items-center gap-2">
                  <BookOpen className="h-3.5 w-3.5 text-volt-400" aria-hidden="true" />
                  {tutor.sessionCount} session{tutor.sessionCount === 1 ? '' : 's'} taught on TutorUG
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-volt-400" aria-hidden="true" />
                  Contact details shared after booking
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
