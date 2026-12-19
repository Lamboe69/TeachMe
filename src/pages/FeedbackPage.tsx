import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Globe, Search, Send, ShieldAlert, Star } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { AppShell } from '@/components/layout/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Textarea } from '@/components/ui/Form';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useToast } from '@/context/ToastContext';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import { feedbackSchema } from '@/utils/schemas';
import type { FeedbackFormValues } from '@/utils/schemas';
import { formatDateTime } from '@/utils/format';

const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent'];

export function FeedbackPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { data: session, error, loading, reload } = useAsyncData(
    () => services.sessions.get(id),
    [id],
  );

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FeedbackFormValues>({
    resolver: zodResolver(feedbackSchema),
    mode: 'onBlur',
    defaultValues: { rating: 0, comment: '' },
  });

  const rating = watch('rating');
  const [hoverRating, setHoverRating] = useState(0);
  const setRating = (value: number) => setValue('rating', value, { shouldValidate: true });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await services.reviews.create(id, {
        rating: values.rating,
        comment: values.comment.trim(),
      });
      toast.success('Thanks for your review', 'Your feedback helps other learners and tutors.');
      navigate(`/sessions/${id}`, { replace: true });
    } catch (caught) {
      const appError = toAppError(caught);
      setSubmitError(appError.message);
      if (appError.fieldErrors.rating) {
        setError('rating', { message: appError.fieldErrors.rating });
      }
      if (appError.fieldErrors.comment) {
        setError('comment', { message: appError.fieldErrors.comment });
      }
    }
  });

  if (loading) {
    return (
      <AppShell title="Review session">
        <div className="mx-auto max-w-2xl" aria-busy="true" aria-label="Loading session">
          <div className="shimmer h-4 w-40 rounded-lg" />
          <div className="shimmer mt-6 h-56 w-full rounded-3xl" />
          <div className="shimmer mt-4 h-72 w-full rounded-[1.25rem]" />
        </div>
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell title="Review session">
      <div className="mx-auto max-w-2xl">
        <Alert
          tone={error.isForbidden ? 'warning' : 'error'}
          title={
            error.isForbidden
              ? 'You do not have access to this session'
              : 'We could not load this session'
          }
          action={
            <Button variant="outline" size="sm" onClick={reload}>
              Try again
            </Button>
          }
        >
          {error.message}
        </Alert>
        <div className="mt-6">
          <ButtonLink to="/sessions" variant="ghost" leftIcon={ArrowLeft}>
            Back to my sessions
          </ButtonLink>
        </div>
      </div>
      </AppShell>
    );
  }

  if (!session) return null;

  // ------------------------------------------------------------ Eligibility
  if (session.status !== 'COMPLETED') {
    return (
      <AppShell title="Review session">
      <div className="mx-auto max-w-xl">
        <div>
          <Card className="px-6 py-12 text-center sm:px-10">
            <span className="icon-tile icon-tile-amber mx-auto h-16 w-16 rounded-2xl">
              <ShieldAlert className="h-7 w-7" aria-hidden="true" />
            </span>
            <h1 className="mt-5 font-display text-2xl font-bold text-white">This session is not complete yet</h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-white/60">
              Reviews can only be left once a session has been completed. This session is currently{' '}
              <strong>{session.status.toLowerCase()}</strong>.
            </p>
            <ButtonLink to={`/sessions/${session.id}`} className="mt-6">
              Back to the session
            </ButtonLink>
          </Card>
        </div>
      </div>
      </AppShell>
    );
  }

  if (session.hasReview) {
    return (
      <AppShell title="Review session">
      <div className="mx-auto max-w-xl">
        <div>
          <div className="hero-panel px-6 py-12 text-center sm:px-10">
            <div className="relative mx-auto w-fit">
              <Avatar name={session.tutor.fullName} src={session.tutor.avatarUrl} size="xl" className="mx-auto" />
              <span className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full bg-emerald-400 text-night-950 ring-4 ring-cobalt-700">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-6 flex justify-center gap-1" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star key={star} className="h-5 w-5 fill-amber-400 text-amber-400" />
              ))}
            </div>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-white sm:text-3xl">You already reviewed this session</h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-white/75">
              Only one review can be submitted per session. Thank you for helping other learners.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <ButtonLink to={`/sessions/${session.id}`}>
                Back to the session
              </ButtonLink>
              <ButtonLink to="/tutors" variant="outline" leftIcon={Search}>
                Find another tutor
              </ButtonLink>
            </div>
          </div>
        </div>
      </div>
      </AppShell>
    );
  }

  // -------------------------------------------------------------- The form
  const shownRating = hoverRating || rating;

  return (
    <AppShell title="Review session">
      <div className="mx-auto max-w-2xl">
        <nav aria-label="Breadcrumb" className="mb-5">
          <Link
            to={`/sessions/${session.id}`}
            className="group inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-white/60 transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
            Back to the session
          </Link>
        </nav>

        <section className="hero-panel px-6 py-8 text-center sm:px-10">
          <Avatar name={session.tutor.fullName} src={session.tutor.avatarUrl} size="xl" className="mx-auto ring-4" />
          <p className="eyebrow mt-5 justify-center">Session feedback</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Rate your session</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-white/75">
            Your review helps other learners choose a tutor and helps tutors improve.
          </p>
          <div className="mx-auto mt-5 inline-flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-white/15 bg-night-950/35 px-4 py-2 text-sm backdrop-blur">
            <span className="truncate font-semibold text-white">{session.tutor.fullName}</span>
            <span className="text-white/35" aria-hidden="true">·</span>
            <span className="text-cobalt-100">{session.subject}</span>
            <span className="text-white/35" aria-hidden="true">·</span>
            <span className="num text-white/70">{formatDateTime(session.scheduledAt)}</span>
          </div>
        </section>

        <Card className="mt-6 p-6 sm:p-8">
          <form onSubmit={onSubmit} noValidate className="space-y-7">
            {submitError ? (
              <Alert tone="error" title="We could not save your review">
                {submitError}
              </Alert>
            ) : null}

            <div className="text-center">
              <p id="rating-label" className="text-sm font-semibold text-white/90">
                How was your session?{' '}
                <span className="text-red-400" aria-hidden="true">
                  *
                </span>
              </p>
              <div
                role="radiogroup"
                aria-label="Rating out of 5 stars"
                aria-invalid={errors.rating ? true : undefined}
                aria-describedby={errors.rating ? 'rating-error' : undefined}
                className="mt-4 inline-flex items-center gap-1 sm:gap-2"
                onMouseLeave={() => setHoverRating(0)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    setRating(Math.min(5, rating + 1));
                  }
                  if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
                    event.preventDefault();
                    setRating(Math.max(1, rating - 1));
                  }
                }}
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= shownRating;
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={star === rating}
                      aria-label={`${star} star${star === 1 ? '' : 's'}`}
                      tabIndex={star === (rating || 1) ? 0 : -1}
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      className="grid h-12 w-12 place-items-center rounded-2xl transition duration-200 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400 motion-reduce:hover:scale-100 sm:h-14 sm:w-14"
                    >
                      <Star
                        className={`h-9 w-9 transition duration-200 sm:h-11 sm:w-11 ${
                          active
                            ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.55)]'
                            : 'text-white/20'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 h-6 font-display text-lg font-bold text-white" aria-live="polite">
                {shownRating > 0 ? (
                  <>
                    <span className="num text-amber-300">{shownRating} / 5</span>
                    <span className="text-white/40"> · </span>
                    {RATING_WORDS[shownRating]}
                  </>
                ) : (
                  <span className="text-sm font-medium text-white/55">Select a rating</span>
                )}
              </p>
              {errors.rating?.message ? (
                <p id="rating-error" className="mt-2 text-sm text-red-300">
                  {errors.rating.message}
                </p>
              ) : null}
            </div>

            <div className="divider-glow" />

            <Textarea
              label="Write your review"
              hint="What did the tutor do well? What should other learners expect?"
              rows={6}
              placeholder="e.g. The tutor explained quadratic equations clearly and gave me plenty of practice questions..."
              error={errors.comment?.message}
              {...register('comment')}
            />

            <div className="flex flex-col gap-4 border-t border-white/[0.07] pt-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2 text-xs text-white/55">
                <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cobalt-300" aria-hidden="true" />
                Reviews are published against the tutor&apos;s profile.
              </p>
              <Button type="submit" size="lg" loading={isSubmitting} leftIcon={Send}>
                {isSubmitting ? 'Submitting review…' : 'Submit review'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
