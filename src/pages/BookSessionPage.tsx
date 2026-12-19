import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, BookOpen, CalendarClock, CalendarDays, Check, Clock, Info, Lock,
  MessageSquareText, ShieldCheck, Timer, Wallet,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { AppShell } from '@/components/layout/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Form';
import { StarRating } from '@/components/ui/StarRating';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useToast } from '@/context/ToastContext';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import { buildBookingSchema } from '@/utils/schemas';
import type { BookingFormValues } from '@/utils/schemas';
import { availabilityForDay, weekdayForDate } from '@/utils/availability';
import { firstName, formatRate, formatUGX, toDateInputValue } from '@/utils/format';

/** Half-hour slots from 08:00 to 20:00 East Africa Time. */
const TIME_SLOTS = Array.from({ length: 25 }, (_, index) => {
  const hours = String(8 + Math.floor(index / 2)).padStart(2, '0');
  const minutes = index % 2 === 0 ? '00' : '30';
  return `${hours}:${minutes}`;
});

const DURATIONS = [
  { value: 30, short: '30 min', label: '30 minutes' },
  { value: 60, short: '1 hr', label: '1 hour' },
  { value: 90, short: '1.5 hr', label: '1 hour 30 minutes' },
  { value: 120, short: '2 hr', label: '2 hours' },
  { value: 180, short: '3 hr', label: '3 hours' },
];

export function BookSessionPage() {
  const { tutorId = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { data: tutor, error: tutorError, loading: tutorLoading } = useAsyncData(
    () => services.tutors.get(tutorId),
    [tutorId],
  );
  const walletState = useAsyncData(() => services.wallet.getWallet(), []);
  const wallet = walletState.data;
  const hourlyRate = tutor?.hourlyRate ?? 0;

  const today = useMemo(() => new Date(), []);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(buildBookingSchema(today)),
    mode: 'onBlur',
    defaultValues: {
      subject: '',
      date: '',
      time: '09:00',
      durationMinutes: 60,
      message: '',
    },
  });

  const subject = watch('subject');
  const date = watch('date');
  const selectedTime = watch('time');
  const durationMinutes = watch('durationMinutes') ?? 60;
  const noteText = watch('message');
  const sessionFee = Math.round(Math.round((hourlyRate * durationMinutes) / 60) / 100) * 100;
  const needsTopUp = !!wallet && wallet.availableBalance < sessionFee;

  const hasSchedule = !!tutor?.availability?.some((slot) => slot.enabled);
  const availableTimes = useMemo(() => {
    if (!tutor || !hasSchedule || !date) return [];
    const times = availabilityForDay(tutor.availability, weekdayForDate(date));
    return TIME_SLOTS.filter((time) => times.includes(time));
  }, [tutor, date, hasSchedule]);

  // Default the subject to the tutor's first one.
  useEffect(() => {
    if (!tutor) return;
    if (!subject && tutor.subjects.length > 0) {
      setValue('subject', tutor.subjects[0]);
    }
  }, [tutor, subject, setValue]);

  useEffect(() => {
    if (!date || availableTimes.length === 0) return;
    if (!availableTimes.includes(selectedTime)) {
      setValue('time', availableTimes[0]);
    }
  }, [date, availableTimes, selectedTime, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);

    if (!hasSchedule) {
      setSubmitError('This tutor has not published any available times yet.');
      return;
    }

    if (!availableTimes.includes(values.time)) {
      setError('time', { message: "Choose one of the tutor's available times." });
      return;
    }

    try {
      const session = await services.sessions.create({
        tutorId,
        subject: values.subject.trim(),
        scheduledAt: `${values.date}T${values.time}:00`,
        durationMinutes: values.durationMinutes,
        message: values.message?.trim() ? values.message.trim() : undefined,
      });

      toast.success(
        'Request sent',
        `${tutor?.fullName ?? 'The tutor'} has been asked to confirm your session.`,
      );
      navigate(`/sessions/${session.id}`, { replace: true });
    } catch (error) {
      const appError = toAppError(error);
      setSubmitError(appError.message);

      if (appError.fieldErrors.scheduledAt) {
        setError('date', { message: appError.fieldErrors.scheduledAt });
      }
      if (appError.fieldErrors.subject) {
        setError('subject', { message: appError.fieldErrors.subject });
      }
    }
  });

  if (tutorLoading) {
    return (
      <AppShell title="Book a session">
        <div aria-busy="true" aria-label="Loading booking form">
          <div className="shimmer h-5 w-40 rounded-md" />
          <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]">
            <div className="space-y-5">
              <div className="glass shimmer h-44" />
              <div className="glass shimmer h-64" />
              <div className="glass shimmer h-40" />
            </div>
            <div className="glass shimmer h-96" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (tutorError) {
    return (
      <AppShell title="Book a session">
        <Alert
          tone="error"
          title={tutorError.isNotFound ? 'Tutor not found' : 'We could not load this tutor'}
        >
          {tutorError.message}
        </Alert>
        <div className="mt-6">
          <ButtonLink to="/tutors" variant="ghost" leftIcon={ArrowLeft}>
            Back to all tutors
          </ButtonLink>
        </div>
      </AppShell>
    );
  }

  if (!tutor) return null;

  const displayName = tutor.fullName;
  const shortName = firstName(tutor.fullName);
  const noSchedule = !!tutor && !hasSchedule;
  const noTimesForDate = hasSchedule && !!date && availableTimes.length === 0;

  // Display-only helpers for the guided layout.
  const upcomingDays = Array.from({ length: 14 }, (_, offset) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const value = toDateInputValue(day);
    return {
      value,
      weekday: day.toLocaleDateString('en-GB', { weekday: 'short' }),
      dayNumber: day.getDate(),
      month: day.toLocaleDateString('en-GB', { month: 'short' }),
      fullLabel: day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
      open: hasSchedule && availabilityForDay(tutor.availability, weekdayForDate(value)).length > 0,
    };
  });
  const prettyDate = date
    ? new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    : null;
  const durationLabel = DURATIONS.find((option) => option.value === durationMinutes)?.label ?? `${durationMinutes} min`;
  const balanceAfter = wallet ? wallet.availableBalance - sessionFee : null;
  const stepDone = [!!subject, !!date && availableTimes.includes(selectedTime), !!noteText?.trim()];

  return (
    <AppShell title="Book a session">
    <div className="pb-8">
      <nav aria-label="Breadcrumb" className="mb-6">
        <Link
          to={`/tutors/${tutor.id}`}
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-white/65 transition hover:text-volt-400"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to {displayName}
        </Link>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        {/* ------------------------------------------------------- Form */}
        <div className="min-w-0 space-y-6">
          <header className="hero-panel p-6 sm:p-8">
            <div className="flex items-center gap-4">
              <Avatar name={tutor.fullName} src={tutor.avatarUrl} size="lg" className="ring-4 ring-white/15" />
              <div className="min-w-0">
                <p className="eyebrow">Book with {shortName}</p>
                <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Request a session</h1>
              </div>
            </div>
            <p className="mt-4 max-w-2xl text-sm text-white/75 sm:text-base">
              Choose one of {shortName}&apos;s available times. Paying holds the session fee in escrow
              and unlocks chat with {shortName}.
            </p>
            <ol className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
              {['Topic & length', 'Day & start', 'Note for tutor'].map((label, index) => (
                <li
                  key={label}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 ${
                    stepDone[index] ? 'bg-volt-400/15 text-volt-300' : 'bg-night-950/40 text-white/70'
                  }`}
                >
                  {stepDone[index] ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <span className="num">{index + 1}.</span>}
                  {label}
                </li>
              ))}
            </ol>
          </header>

          <form onSubmit={onSubmit} noValidate className="space-y-6">
            {submitError ? (
              <Alert tone="error" title="We could not send your request">
                {submitError}
              </Alert>
            ) : null}

            {/* Step 1 */}
            <section className="glass p-5 sm:p-7">
              <StepHeading step={1} icon={BookOpen} title="What do you need help with?" subtitle="Pick the course unit and how long you'd like to meet." />
              <div className="mt-6 space-y-5">
                <Select
                  label="Subject"
                  error={errors.subject?.message}
                  required
                  options={tutor.subjects.map((item) => ({ value: item, label: item }))}
                  placeholder="Choose a subject"
                  {...register('subject')}
                />

                <div className="space-y-2">
                  <p id="duration-label" className="text-sm font-medium text-white/80">
                    Duration<span className="ml-0.5 text-red-300" aria-hidden="true">*</span>
                  </p>
                  <div role="group" aria-labelledby="duration-label" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {DURATIONS.map((option) => {
                      const active = durationMinutes === option.value;
                      const fee = Math.round(Math.round((hourlyRate * option.value) / 60) / 100) * 100;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setValue('durationMinutes', option.value, { shouldValidate: true })}
                          className={`flex min-h-14 flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-400 ${
                            active
                              ? 'border-volt-400/70 bg-volt-400/10 text-white shadow-[0_0_0_1px_rgba(212,255,36,0.35),0_10px_24px_-14px_rgba(212,255,36,0.7)]'
                              : 'border-white/10 bg-white/[0.03] text-white/75 hover:border-cobalt-400/50 hover:bg-cobalt-500/10'
                          }`}
                        >
                          <span className="text-sm font-bold">{option.short}</span>
                          <span className={`num mt-0.5 text-[11px] ${active ? 'text-volt-300' : 'text-white/50'}`}>{formatUGX(fee)}</span>
                        </button>
                      );
                    })}
                  </div>
                  {errors.durationMinutes?.message ? (
                    <p className="text-sm text-red-300">{errors.durationMinutes.message}</p>
                  ) : null}
                </div>
              </div>
            </section>

            {/* Step 2 */}
            <section className="glass p-5 sm:p-7">
              <StepHeading step={2} icon={CalendarDays} title="When should you meet?" subtitle={`Days ${shortName} teaches are highlighted. All times are East Africa Time.`} />

              {!noSchedule && (
                <div className="mt-6">
                  <ul className="grid grid-cols-7 gap-1.5 sm:gap-2" aria-label="Next two weeks">
                    {upcomingDays.map((day) => {
                      const active = date === day.value;
                      return (
                        <li key={day.value}>
                          <button
                            type="button"
                            aria-pressed={active}
                            aria-label={`${day.fullLabel}${day.open ? '' : ', tutor unavailable'}`}
                            disabled={!day.open}
                            onClick={() => setValue('date', day.value, { shouldValidate: true })}
                            className={`flex w-full flex-col items-center rounded-xl border px-0.5 py-2 sm:rounded-2xl sm:py-2.5 transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt-400 disabled:cursor-not-allowed ${
                              active
                                ? 'border-transparent bg-gradient-to-b from-volt-300 to-volt-400 text-night-950 shadow-[0_12px_24px_-12px_rgba(212,255,36,0.8)]'
                                : day.open
                                  ? 'border-white/10 bg-white/[0.04] text-white hover:-translate-y-0.5 hover:border-cobalt-400/50'
                                  : 'border-white/5 bg-transparent text-white/50'
                            }`}
                          >
                            <span className="text-[10px] font-semibold uppercase tracking-wide sm:text-[11px]">{day.weekday}</span>
                            <span className="num font-display text-lg font-extrabold leading-tight sm:text-xl">{day.dayNumber}</span>
                            <span className="text-[10px] sm:text-[11px]">{day.month}</span>
                            <span
                              className={`mt-1 h-1.5 w-1.5 rounded-full ${active ? 'bg-night-950' : day.open ? 'bg-volt-400' : 'bg-white/15'}`}
                              aria-hidden="true"
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <Input
                  label="Date"
                  type="date"
                  min={toDateInputValue(today)}
                  error={errors.date?.message}
                  required
                  {...register('date')}
                />

                <Select
                  label="Time"
                  error={errors.time?.message}
                  required
                  disabled={!date || noSchedule}
                  placeholder={hasSchedule && !date ? 'Pick a date first' : undefined}
                  options={availableTimes.map((time) => ({ value: time, label: time }))}
                  {...register('time')}
                />
              </div>

              {availableTimes.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/50">Quick pick a start</p>
                  <div className="flex flex-wrap gap-2">
                    {availableTimes.map((time) => (
                      <button
                        key={time}
                        type="button"
                        aria-pressed={selectedTime === time}
                        onClick={() => setValue('time', time, { shouldValidate: true })}
                        className="chip num min-h-10"
                      >
                        {time}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-4">
                {noSchedule ? (
                  <Alert tone="warning" title="Availability not published">
                    {firstName(tutor.fullName)} has not published any available times yet, so booking
                    is not open. Check back later.
                  </Alert>
                ) : date && tutor.availability && tutor.availability.length > 0 ? (
                  availableTimes.length > 0 ? (
                    <p className="flex items-start gap-2 text-xs text-volt-300">
                      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      Showing only times {shortName} is available on this day.
                    </p>
                  ) : (
                    <Alert tone="warning" title="Not available on this day">
                      {firstName(tutor.fullName)} has not set any times for this day. Pick another
                      date.
                    </Alert>
                  )
                ) : null}
              </div>
            </section>

            {/* Step 3 */}
            <section className="glass p-5 sm:p-7">
              <StepHeading step={3} icon={MessageSquareText} title="Anything your tutor should know?" subtitle="Optional, but it helps them come prepared." />
              <div className="mt-6">
                <Textarea
                  label="What would you like help with?"
                  hint="Sharing the topic helps your tutor prepare. A couple of sentences is plenty."
                  optional
                  rows={5}
                  placeholder="e.g. I am stuck on integration by parts and my MAT 1201 CAT is next week."
                  error={errors.message?.message}
                  {...register('message')}
                />
              </div>
            </section>

            {/* Submit */}
            <div className="glass-strong flex flex-col gap-4 p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className="icon-tile icon-tile-volt h-10 w-10">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="text-xs leading-relaxed text-white/70">
                  <span className="block text-sm font-bold text-white">
                    You pay <span className="num">{formatUGX(sessionFee)}</span> now, held safely in escrow
                  </span>
                  Your wallet is charged now and the fee is held by TutorUG until the session is
                  completed. Cancel before then for a full refund.
                </p>
              </div>
              <Button
                type="submit"
                size="lg"
                loading={isSubmitting}
                disabled={needsTopUp || walletState.loading || noSchedule || noTimesForDate}
                leftIcon={CalendarClock}
                className="w-full shrink-0 whitespace-nowrap md:w-auto"
              >
                {needsTopUp
                  ? 'Top up to book'
                  : noSchedule
                    ? 'Not accepting bookings'
                    : noTimesForDate
                      ? 'Choose another date'
                      : isSubmitting
                        ? 'Processing payment…'
                        : 'Pay & request session'}
              </Button>
            </div>
          </form>
        </div>

        {/* -------------------------------------------------- Summary card */}
        <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <div className="glass-strong ring-gradient p-6">
            <p className="eyebrow">Booking summary</p>
            <div className="mt-4 flex items-start gap-4">
              <Avatar name={tutor.fullName} src={tutor.avatarUrl} size="md" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-bold text-white">{displayName}</p>
                <StarRating value={tutor.rating} size="xs" className="mt-1" />
                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-300">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Chat unlocks after payment
                </p>
              </div>
            </div>

            {tutor.subjects.length > 0 ? (
              <ul className="mt-4 flex flex-wrap gap-1.5">
                {tutor.subjects.map((item) => (
                  <li key={item}>
                    <Badge tone="brand">{item}</Badge>
                  </li>
                ))}
              </ul>
            ) : null}

            <dl className="mt-5 space-y-2.5 rounded-2xl border border-white/5 bg-night-950/40 p-4 text-sm">
              <SummaryRow icon={BookOpen} label="Subject" value={subject || '—'} />
              <SummaryRow icon={CalendarDays} label="Day" value={prettyDate ?? 'Not chosen yet'} muted={!prettyDate} />
              <SummaryRow icon={Clock} label="Start" value={date && availableTimes.includes(selectedTime) ? `${selectedTime} EAT` : '—'} muted={!date} />
              <SummaryRow icon={Timer} label="Length" value={durationLabel} />
            </dl>

            <div className="mt-5 space-y-2 text-sm">
              <div className="flex items-center justify-between text-white/65">
                <span>Rate</span>
                <span className="num">{formatRate(tutor.hourlyRate)}</span>
              </div>
              <div className="flex items-center justify-between text-white/65">
                <span>Duration</span>
                <span className="num">× {durationMinutes} min</span>
              </div>
              <div className="divider-glow !my-3" />
              <p className="flex items-end justify-between gap-2">
                <span className="text-xs text-white/60">Session fee ({durationMinutes} min)</span>
                <span className="num font-display text-2xl font-extrabold text-white">{formatUGX(sessionFee)}</span>
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl border border-volt-400/25 bg-volt-400/[0.08] px-3 py-2.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-volt-300">
                <Wallet className="h-4 w-4" aria-hidden="true" />
                Wallet balance
              </span>
              <span className="num text-sm font-bold text-volt-300">
                {wallet ? formatUGX(wallet.availableBalance) : '—'}
              </span>
            </div>
            {balanceAfter !== null && balanceAfter >= 0 && (
              <p className="mt-2 flex items-center justify-between px-3 text-xs text-white/55">
                <span>After booking</span>
                <span className="num">{formatUGX(balanceAfter)}</span>
              </p>
            )}
            {needsTopUp && (
              <div className="mt-3 flex gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  You need {formatUGX(sessionFee - (wallet?.availableBalance ?? 0))} more.{' '}
                  <Link to="/wallet" className="font-bold underline">
                    Top up your wallet
                  </Link>
                </span>
              </div>
            )}

            <div className="divider-glow my-5" />

            <ol className="space-y-3">
              {[
                'You send this request and your wallet is charged.',
                'The tutor accepts or declines.',
                'TutorUG releases the fee after you both confirm the session.',
              ].map((step, index) => (
                <li key={step} className="flex gap-3 text-sm text-white/70">
                  <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full border border-cobalt-400/40 bg-cobalt-500/20 text-xs font-bold text-cobalt-200">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
    </AppShell>
  );
}

function StepHeading({
  step,
  icon: Icon,
  title,
  subtitle,
}: {
  step: number;
  icon: typeof BookOpen;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-start gap-4">
      <span className="icon-tile icon-tile-cobalt relative">
        <Icon className="h-5 w-5" aria-hidden="true" />
        <span className="num absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-volt-400 text-[10px] font-black text-night-950">
          {step}
        </span>
      </span>
      <div className="min-w-0">
        <h2 className="font-display text-lg font-bold text-white sm:text-xl">{title}</h2>
        <p className="mt-0.5 text-sm text-white/60">{subtitle}</p>
      </div>
    </div>
  );
}

function SummaryRow({
  icon: Icon,
  label,
  value,
  muted,
}: {
  icon: typeof BookOpen;
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-2 text-white/55">
        <Icon className="h-4 w-4 text-cobalt-300" aria-hidden="true" />
        {label}
      </dt>
      <dd className={`num truncate text-right font-semibold ${muted ? 'text-white/50' : 'text-white'}`}>{value}</dd>
    </div>
  );
}
