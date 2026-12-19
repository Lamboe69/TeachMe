import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Send } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Textarea } from '@/components/ui/Form';
import { services } from '@/services';
import type { Assessment, AssessmentAnswers } from '@/services/assessment.types';
import { cn } from '@/utils/cn';

const AUTOSAVE_MS = 5_000;
const MAX_ANSWER = 2_000;

/** The running quiz: countdown, autosave, and the signals an admin sees. */
export function AssessmentQuiz({
  assessment,
  submitting,
  onSubmit,
}: {
  assessment: Assessment;
  submitting: boolean;
  onSubmit: (payload: AssessmentAnswers) => void;
}) {
  const { id, questions } = assessment;
  const [answers, setAnswers] = useState<Record<string, string>>(assessment.answers);
  const [deadline] = useState(() => Date.now() + (assessment.secondsLeft ?? 0) * 1000);
  const [secondsLeft, setSecondsLeft] = useState(assessment.secondsLeft ?? 0);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const latest = useRef<AssessmentAnswers>({ answers: assessment.answers, tabSwitches: 0, pastes: 0 });
  const dirty = useRef(false);
  const autoSubmitted = useRef(false);

  const answer = (questionId: string, value: string) => {
    const next = { ...latest.current.answers, [questionId]: value };
    latest.current = { ...latest.current, answers: next };
    dirty.current = true;
    setAnswers(next);
  };

  const submit = useCallback(() => {
    setConfirming(false);
    dirty.current = false;
    onSubmit(latest.current);
  }, [onSubmit]);

  // Countdown against a fixed deadline, so a throttled background tab stays correct.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0 && !autoSubmitted.current) {
        autoSubmitted.current = true;
        submit();
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [deadline, submit]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!dirty.current) return;
      dirty.current = false;
      services.assessments.saveAnswers(id, latest.current).then(
        () => setSaveFailed(false),
        () => {
          dirty.current = true;
          setSaveFailed(true);
        },
      );
    }, AUTOSAVE_MS);
    return () => window.clearInterval(timer);
  }, [id]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return;
      latest.current = { ...latest.current, tabSwitches: latest.current.tabSwitches + 1 };
      dirty.current = true;
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const unanswered = questions.filter((q) => !answers[q.id]?.trim()).length;
  const clock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-5">
      <div className="glass-strong sticky top-20 z-10 flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div className="min-w-0">
          <p className="truncate font-display font-bold text-white">{assessment.unit}</p>
          <p className="text-xs text-white/60" aria-live="polite">
            {saveFailed ? 'Connection problem: your latest answers are not saved yet.' : `${questions.length - unanswered} of ${questions.length} answered`}
          </p>
        </div>
        <span
          role="timer"
          aria-label="Time left"
          className={cn('num inline-flex items-center gap-2 font-display text-2xl font-bold', secondsLeft <= 60 ? 'text-rose-300' : 'text-volt-400')}
        >
          <Clock className="h-5 w-5" aria-hidden="true" />{clock}
        </span>
      </div>

      <ol className="space-y-4">
        {questions.map((q, index) => (
          <li key={q.id} className="glass p-5 sm:p-6">
            {q.options.length ? (
              <fieldset disabled={submitting}>
                <legend className="text-base font-semibold text-white">{index + 1}. {q.prompt}</legend>
                <div className="mt-4 grid gap-2">
                  {q.options.map((option, i) => {
                    const checked = answers[q.id] === String(i);
                    return (
                      <label
                        key={option}
                        className={cn(
                          'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 text-sm transition',
                          checked ? 'border-volt-400/70 bg-volt-400/10 text-white' : 'border-white/10 bg-white/[0.03] text-white/80 hover:border-white/25',
                        )}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          className="h-4 w-4 shrink-0 accent-[#d4ff24]"
                          checked={checked}
                          onChange={() => answer(q.id, String(i))}
                        />
                        {option}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : (
              <Textarea
                label={`${index + 1}. ${q.prompt}`}
                hint="A short paragraph in your own words is enough."
                rows={6}
                maxLength={MAX_ANSWER}
                disabled={submitting}
                value={answers[q.id] ?? ''}
                onChange={(e) => answer(q.id, e.target.value)}
                onPaste={() => {
                  latest.current = { ...latest.current, pastes: latest.current.pastes + 1 };
                }}
              />
            )}
          </li>
        ))}
      </ol>

      <div className="flex justify-end">
        <Button size="lg" leftIcon={Send} loading={submitting} onClick={() => setConfirming(true)}>
          {submitting ? 'Marking your answers…' : 'Submit answers'}
        </Button>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Submit your answers?"
        description={unanswered ? `${unanswered} question${unanswered === 1 ? ' is' : 's are'} still blank. You cannot change anything after submitting.` : 'You cannot change anything after submitting.'}
        confirmLabel="Submit"
        cancelLabel="Keep working"
        confirmVariant="primary"
        onConfirm={submit}
        onClose={() => setConfirming(false)}
      />
    </div>
  );
}
