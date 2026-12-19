import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Sparkles, X } from 'lucide-react';
import { useDismissible } from '@/hooks/useDismissible';
import type { Session, Wallet } from '@/types';

interface Step {
  key: string;
  label: string;
  hint: string;
  to: string;
  done: boolean;
}

function buildSteps(sessions: Session[], wallet: Wallet | null): Step[] {
  const completed = sessions.filter((s) => s.status === 'COMPLETED');
  const firstUnreviewed = completed.find((s) => !s.hasReview);
  return [
    {
      key: 'wallet',
      label: 'Top up your wallet',
      hint: 'Add money with MTN MoMo or Airtel Money',
      to: '/wallet',
      done: (wallet?.availableBalance ?? 0) > 0,
    },
    {
      key: 'book',
      label: 'Book your first session',
      hint: 'Pick a tutor and a time that suits you',
      to: '/tutors',
      done: sessions.length > 0,
    },
    {
      key: 'complete',
      label: 'Complete a session',
      hint: 'Attend, then confirm it happened',
      to: '/sessions',
      done: completed.length > 0,
    },
    {
      key: 'review',
      label: 'Review your sessions',
      hint: 'Leave a star rating for each tutor',
      to: firstUnreviewed ? `/sessions/${firstUnreviewed.id}/feedback` : '/sessions',
      done: completed.length > 0 && completed.every((s) => s.hasReview),
    },
  ];
}

/**
 * A first-run checklist that teaches the four things a new learner needs to
 * do. It disappears once every step is done or the learner dismisses it.
 */
export function GettingStarted({
  sessions,
  wallet,
  userId,
}: {
  sessions: Session[];
  wallet: Wallet | null;
  userId?: string;
}) {
  const { dismissed, dismiss } = useDismissible(`tutorug.gettingStarted.dismissed.${userId ?? 'anon'}`);
  const steps = buildSteps(sessions, wallet);
  const doneCount = steps.filter((s) => s.done).length;

  if (dismissed || doneCount === steps.length) return null;

  const nextKey = steps.find((s) => !s.done)?.key;

  return (
    <section className="glass p-5 sm:p-6" aria-labelledby="getting-started-heading">
      <div className="flex items-center gap-4">
        <span className="icon-tile icon-tile-volt hidden sm:grid">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Getting started</p>
          <p id="getting-started-heading" className="mt-0.5 text-xs text-white/65 sm:text-sm">
            A few quick steps to make the most of TutorUG
          </p>
        </div>
        <span className="num shrink-0 font-display text-lg font-extrabold text-white">
          {doneCount}<span className="text-white/45">/{steps.length}</span>
        </span>
        <button
          type="button"
          onClick={dismiss}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white/50 transition hover:bg-white/5 hover:text-white"
          aria-label="Dismiss getting started"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div
        className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]"
        role="progressbar"
        aria-label="Getting started progress"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={doneCount}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-cobalt-400 to-volt-400 transition-all duration-300"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>

      <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => {
          const isNext = step.key === nextKey;
          return (
            <li key={step.key} className="min-w-0">
              <Link
                to={step.to}
                className={`group flex h-full items-start gap-3 rounded-2xl border p-3 transition ${
                  isNext
                    ? 'border-volt-400/40 bg-volt-400/[0.07] hover:bg-volt-400/[0.12]'
                    : 'border-white/[0.06] bg-white/[0.02] hover:border-cobalt-400/40 hover:bg-white/[0.05]'
                }`}
              >
                {step.done ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
                ) : (
                  <span
                    className={`num mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] font-bold ${
                      isNext ? 'border-volt-400 text-volt-400' : 'border-white/25 text-white/55'
                    }`}
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-semibold ${step.done ? 'text-white/50 line-through' : 'text-white'}`}>
                    {step.label}
                    {step.done ? <span className="sr-only"> (done)</span> : null}
                  </span>
                  {!step.done && <span className="mt-0.5 block text-xs text-white/55">{step.hint}</span>}
                </span>
                {!step.done && (
                  <ArrowRight
                    className={`mt-0.5 h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${isNext ? 'text-volt-400' : 'text-cobalt-300'}`}
                    aria-hidden="true"
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
