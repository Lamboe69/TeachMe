import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, ArrowUpDown, BadgeCheck, BookOpen, CalendarClock, GraduationCap, Lock, MapPin, Search, ShieldCheck,
  Sparkles, SlidersHorizontal, Star, Users, Wallet, X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDismissible } from '@/hooks/useDismissible';
import { services } from '@/services';
import { availabilitySummary } from '@/utils/availability';
import { formatUGX } from '@/utils/format';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import type { TutorSummary } from '@/types';

const SORTS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'rating', label: 'Top rated' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'sessions', label: 'Most sessions' },
];
const PRICES = [
  { value: 'any', label: 'Any price' },
  { value: '10000', label: 'Up to UGX 10,000' },
  { value: '15000', label: 'Up to UGX 15,000' },
  { value: '20000', label: 'Up to UGX 20,000' },
];
const RATINGS = [
  { value: 'any', label: 'Any rating' },
  { value: '4.5', label: '4.5 & up' },
  { value: '4.0', label: '4.0 & up' },
];

function sortTutors(tutors: TutorSummary[], key: string): TutorSummary[] {
  const copy = [...tutors];
  switch (key) {
    case 'rating':
      copy.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
      break;
    case 'price-asc':
      copy.sort((a, b) => a.hourlyRate - b.hourlyRate);
      break;
    case 'price-desc':
      copy.sort((a, b) => b.hourlyRate - a.hourlyRate);
      break;
    case 'sessions':
      copy.sort((a, b) => b.sessionCount - a.sessionCount);
      break;
    default:
      copy.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.sessionCount - a.sessionCount);
  }
  return copy;
}

/** Native select dressed as a dark field with a leading icon. */
function FilterSelect({
  icon: Icon,
  label,
  value,
  onChange,
  options,
}: {
  icon: typeof Star;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="relative min-w-0">
      <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cobalt-300" aria-hidden="true" />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="field-dark h-11 cursor-pointer appearance-none !py-0 pl-10 pr-9 text-sm font-semibold"
        style={{ colorScheme: 'dark' }}
      >
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <svg viewBox="0 0 20 20" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 fill-white/40" aria-hidden="true">
        <path d="M5.5 7.5 10 12l4.5-4.5z" />
      </svg>
    </div>
  );
}

function TutorCardSkeleton() {
  return (
    <div className="glass p-6" aria-hidden="true">
      <div className="flex items-start gap-4">
        <div className="shimmer h-16 w-16 rounded-full" />
        <div className="flex-1 space-y-2 pt-1">
          <div className="shimmer h-4 w-2/3 rounded-md" />
          <div className="shimmer h-3 w-1/3 rounded-md" />
        </div>
      </div>
      <div className="mt-5 flex gap-2">
        <div className="shimmer h-5 w-20 rounded-md" />
        <div className="shimmer h-5 w-16 rounded-md" />
      </div>
      <div className="mt-4 space-y-2">
        <div className="shimmer h-3 w-full rounded-md" />
        <div className="shimmer h-3 w-4/5 rounded-md" />
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-white/5 pt-5">
        <div className="shimmer h-6 w-28 rounded-md" />
        <div className="shimmer h-9 w-28 rounded-xl" />
      </div>
    </div>
  );
}

function TutorCard({ tutor }: { tutor: TutorSummary }) {
  const availability = availabilitySummary(tutor.availability);
  const isTop = tutor.rating != null && tutor.rating >= 4.8;

  return (
    <article
      data-testid="tutor-card"
      className={`glass glass-hover group flex flex-col p-6 focus-within:border-cobalt-400/60 ${isTop ? 'ring-gradient' : ''}`}
    >
      {/* Identity */}
      <div className="flex items-start gap-4">
        <div className="relative shrink-0">
          <Avatar name={tutor.fullName} src={tutor.avatarUrl} size="lg" />
          {isTop && (
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-volt-400 px-1.5 py-px text-[10px] font-black tracking-wide text-night-950 shadow-[0_4px_12px_-4px_rgba(212,255,36,0.8)]">
              TOP
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="truncate font-display text-lg font-bold text-white">{tutor.fullName}</h3>
            {tutor.verified ? (
              <BadgeCheck className="h-5 w-5 shrink-0 text-cobalt-300" aria-label="Verified tutor" role="img" />
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/60">
            {tutor.featured ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-volt-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-volt-300 ring-1 ring-volt-400/30">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Featured
              </span>
            ) : null}
            {tutor.location && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-cobalt-300" aria-hidden="true" />
                <span className="truncate">{tutor.location}</span>
              </span>
            )}
            {tutor.yearsExperience ? (
              <span className="inline-flex items-center gap-1">
                <GraduationCap className="h-3.5 w-3.5 text-cobalt-300" aria-hidden="true" />
                Year {tutor.yearsExperience} student
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/10 px-2 py-1 text-sm font-bold text-white ring-1 ring-amber-400/25">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
            <span className="num">{tutor.rating != null ? tutor.rating.toFixed(1) : 'New tutor'}</span>
          </span>
          <span className="mt-1 text-[11px] text-white/50">
            {tutor.reviewCount} review{tutor.reviewCount === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* Subjects */}
      {tutor.subjects.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Course units">
          {tutor.subjects.map((subject) => (
            <li key={subject} className="tag">{subject}</li>
          ))}
        </ul>
      )}

      {tutor.assessedUnits?.length ? (
        <p className="mt-3 flex items-start gap-1.5 text-xs font-medium text-emerald-300">
          <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          Assessed: {tutor.assessedUnits.map((u) => `${u.score}% in ${u.unit}`).join(', ')}
        </p>
      ) : null}

      {tutor.bio && (
        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-white/60">{tutor.bio}</p>
      )}

      {/* Availability + sessions */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <span className={`inline-flex items-center gap-1.5 font-medium ${availability ? 'text-volt-300' : 'text-white/50'}`}>
          <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {availability ?? 'No weekly schedule published yet'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-white/55">
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="num">{tutor.sessionCount}</span> session{tutor.sessionCount === 1 ? '' : 's'}
        </span>
      </div>

      {/* Price + CTA */}
      <div className="mt-auto pt-5">
        <div className="divider-glow mb-4" />
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">From</p>
            <p className="font-display text-xl font-extrabold leading-tight text-white">
              <span className="num">{formatUGX(tutor.hourlyRate)}</span>
              <span className="ml-1 text-sm font-semibold text-white/50">/ hr</span>
            </p>
          </div>
          <Link
            to={`/tutors/${tutor.id}`}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-bold text-white transition duration-200 after:absolute after:inset-0 after:rounded-[1.25rem] after:content-[''] hover:border-volt-400/60 hover:bg-volt-400 hover:text-night-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-400 group-hover:border-volt-400/50"
          >
            View profile
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-white/50">
          <Lock className="h-3 w-3" aria-hidden="true" />
          Chat unlocks after booking
        </p>
      </div>
    </article>
  );
}

export function TutorsPageNew() {
  const [searchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(() => searchParams.get('search') ?? '');
  const [subjectFilter, setSubjectFilter] = useState(() => searchParams.get('subject') ?? 'All');
  const [sortKey, setSortKey] = useState('recommended');
  const [maxPrice, setMaxPrice] = useState('any');
  const [minRating, setMinRating] = useState('any');
  const search = useDebouncedValue(searchInput, 300);
  const { dismissed, dismiss } = useDismissible('tutorug.tutors.escrowTip');

  const query = useMemo(() => ({
    search: search || undefined,
    subject: subjectFilter !== 'All' ? subjectFilter : undefined,
  }), [search, subjectFilter]);

  const { data, error, loading, reload } = useAsyncData(() => services.tutors.list(query), [query]);
  const subjectsState = useAsyncData(() => services.tutors.getSubjects(), []);
  const tutors: TutorSummary[] = useMemo(() => data?.content ?? [], [data]);

  const subjectOptions = useMemo(() => {
    const all = subjectsState.data ?? [];
    if (subjectFilter !== 'All' && !all.includes(subjectFilter)) return [subjectFilter, ...all];
    return all;
  }, [subjectsState.data, subjectFilter]);

  const visible = useMemo(() => {
    const priceCeiling = maxPrice === 'any' ? null : Number(maxPrice);
    const ratingFloor = minRating === 'any' ? null : Number(minRating);
    const filtered = tutors.filter(
      (tutor) =>
        (priceCeiling === null || tutor.hourlyRate <= priceCeiling) &&
        (ratingFloor === null || (tutor.rating ?? 0) >= ratingFloor),
    );
    return sortTutors(filtered, sortKey);
  }, [tutors, maxPrice, minRating, sortKey]);

  const filtersActive = searchInput.trim() !== '' || subjectFilter !== 'All' || maxPrice !== 'any' || minRating !== 'any';
  const clearFilters = () => {
    setSearchInput('');
    setSubjectFilter('All');
    setMaxPrice('any');
    setMinRating('any');
    setSortKey('recommended');
  };

  const activeLabels = [
    searchInput.trim() ? `“${searchInput.trim()}”` : null,
    subjectFilter !== 'All' ? subjectFilter : null,
    maxPrice !== 'any' ? PRICES.find((p) => p.value === maxPrice)?.label : null,
    minRating !== 'any' ? `${RATINGS.find((r) => r.value === minRating)?.label} stars` : null,
  ].filter(Boolean) as string[];

  return (
    <AppShell title="Find a tutor">
      <div className="space-y-6">
        {/* Hero with search front and centre */}
        <section className="hero-panel px-5 py-8 sm:px-10 sm:py-10">
          <div className="grid items-end gap-8 lg:grid-cols-[1fr_auto]">
            <div className="min-w-0">
              <p className="eyebrow">Peer tutoring</p>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                Find your perfect tutor
              </h2>
              <p className="mt-3 max-w-2xl text-white/75 sm:text-lg">
                Browse fellow university students offering tutoring for course units. Filter by course unit, price and rating — all payments secured by TutorUG.
              </p>
            </div>
            <div className="hidden items-center gap-6 lg:flex" aria-hidden="true">
              <div className="flex -space-x-3">
                {tutors.slice(0, 4).map((tutor) => (
                  <Avatar key={tutor.id} name={tutor.fullName} src={tutor.avatarUrl} size="md" className="ring-2 ring-[#0d3d8a]" />
                ))}
              </div>
              <div>
                <p className="num font-display text-3xl font-extrabold text-white">{data ? tutors.length : '—'}</p>
                <p className="text-xs font-semibold uppercase tracking-wider text-white/60">tutors ready</p>
              </div>
            </div>
          </div>

          <div className="relative mt-7">
            <Search className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-white/60" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search tutors"
              placeholder="Search by name, course unit or location…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="h-14 w-full rounded-2xl border border-white/15 bg-night-950/60 pl-12 pr-12 text-sm font-medium sm:text-base text-white shadow-[0_20px_40px_-20px_rgba(0,0,0,0.8)] outline-none backdrop-blur transition placeholder:text-white/40 focus:border-volt-400/70 focus:ring-4 focus:ring-volt-400/15"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-white/50 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-white/70">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-volt-400" aria-hidden="true" /> Escrow-protected payments</span>
            <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 text-volt-400" aria-hidden="true" /> Verified university students</span>
            <span className="inline-flex items-center gap-1.5"><Wallet className="h-4 w-4 text-volt-400" aria-hidden="true" /> MTN MoMo &amp; Airtel Money</span>
          </div>
        </section>

        {/* Escrow reassurance (learn once, dismissible) */}
        {!dismissed && (
          <div className="glass flex items-start gap-4 p-4 sm:items-center">
            <span className="icon-tile icon-tile-volt h-10 w-10">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="min-w-0 flex-1 text-sm text-white/70">
              <span className="font-bold text-white">Your money is protected.</span>{' '}
              When you book, the fee is held in escrow by TutorUG and only released once the session is done.{' '}
              <Link to="/help" className="font-bold text-volt-400 hover:underline">How it works →</Link>
            </p>
            <button type="button" onClick={dismiss} aria-label="Dismiss" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white/50 transition hover:bg-white/5 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Filters */}
        <section className="glass p-4 sm:p-5" aria-label="Filters">
          <div className="flex flex-wrap gap-2">
            {['All', ...subjectOptions].map((subject) => (
              <button
                key={subject}
                type="button"
                onClick={() => setSubjectFilter(subject)}
                aria-pressed={subjectFilter === subject}
                className="chip min-h-10"
              >
                {subject}
              </button>
            ))}
          </div>

          <div className="divider-glow my-4" />

          <div className="grid gap-3 sm:grid-cols-[auto_1fr_1fr_1fr] sm:items-center">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/50">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> Refine
            </p>
            <FilterSelect icon={ArrowUpDown} label="Sort tutors by" value={sortKey} onChange={setSortKey} options={SORTS} />
            <FilterSelect icon={Wallet} label="Maximum price per session" value={maxPrice} onChange={setMaxPrice} options={PRICES} />
            <FilterSelect icon={Star} label="Minimum tutor rating" value={minRating} onChange={setMinRating} options={RATINGS} />
          </div>
        </section>

        {error && (
          <Alert tone="error" title="We could not load tutors" action={<Button variant="outline" size="sm" onClick={reload}>Try again</Button>}>
            {error.message}
          </Alert>
        )}

        {loading && !data && (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading tutors">
            {Array.from({ length: 6 }).map((_, i) => <TutorCardSkeleton key={i} />)}
          </div>
        )}

        {data && !error && (
          <>
            {/* Results bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <p aria-live="polite" className="text-sm font-semibold text-white/70">
                  <span className="num font-display text-lg font-extrabold text-white">{visible.length}</span>{' '}
                  tutor{visible.length !== 1 ? 's' : ''} found
                </p>
                {activeLabels.length > 0 && (
                  <span className="hidden text-sm text-white/50 sm:inline">for</span>
                )}
                {activeLabels.map((label) => (
                  <span key={label} className="tag max-w-[12rem] truncate">{label}</span>
                ))}
              </div>
              {filtersActive && (
                <div className="flex items-center gap-3">
                  <span className="sr-only">Filters applied to your search</span>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-bold text-volt-400 transition hover:bg-volt-400/10"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    Clear all filters
                  </button>
                </div>
              )}
            </div>

            {visible.length === 0 ? (
              <div className="glass flex flex-col items-center px-6 py-14 text-center">
                <span className="icon-tile icon-tile-cobalt h-16 w-16 rounded-2xl">
                  <Search className="h-7 w-7" aria-hidden="true" />
                </span>
                <p className="mt-5 font-display text-xl font-bold text-white">No tutors match your filters</p>
                <p className="mt-2 max-w-sm text-sm text-white/60">Try widening the price or rating, or a different course unit.</p>
                <Button variant="outline" className="mt-6" leftIcon={X} onClick={clearFilters}>
                  Clear all filters
                </Button>
              </div>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {visible.map((tutor) => <TutorCard key={tutor.id} tutor={tutor} />)}
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
