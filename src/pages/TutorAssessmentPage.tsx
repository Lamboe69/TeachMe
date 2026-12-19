import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, ClipboardCheck, Clock, Hourglass, Play, RotateCcw, Sparkles } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { AssessmentQuiz } from '@/components/tutor/AssessmentQuiz';
import { NotesPicker } from '@/components/tutor/NotesPicker';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Form';
import { LoadError } from '@/components/ui/LoadError';
import { LoadingState } from '@/components/ui/Spinner';
import { useToast } from '@/context/ToastContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import type { Assessment, AssessmentAnswers, AssessmentOverview } from '@/services/assessment.types';
import { toAppError } from '@/utils/apiError';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/format';

const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 15 * 1024 * 1024;

function checkNotes(files: File[]): string | null {
  if (!files.length) return 'Upload your lecture notes for this unit.';
  if (files.length > MAX_FILES) return `Upload at most ${MAX_FILES} files.`;
  if (files.some((f) => f.size > MAX_FILE_BYTES)) return 'Each file can be up to 5 MB.';
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL_BYTES) return 'Your files can be up to 15 MB in total.';
  return null;
}

/** Tutors prove they know a course unit here before students can find them. */
export function TutorAssessmentPage() {
  const toast = useToast();
  const state = useAsyncData(() => services.assessments.getOverview(), []);
  const { data, setData, reload } = state;
  const [busy, setBusy] = useState(false);
  const current = data?.current ?? null;

  const run = useCallback(async (action: () => Promise<AssessmentOverview>) => {
    setBusy(true);
    try {
      setData(await action());
      window.scrollTo({ top: 0 });
    } catch (err) {
      toast.error('That did not work', toAppError(err).message);
      reload(); // show where the server thinks we are
    } finally {
      setBusy(false);
    }
  }, [setData, reload, toast]);

  // The quiz is being written or marked by a request from before a refresh.
  const waiting = current?.status === 'PREPARING';
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(reload, 5_000);
    return () => window.clearInterval(timer);
  }, [waiting, reload]);

  const currentId = current?.id;
  const submit = useCallback((payload: AssessmentAnswers) => {
    if (currentId) void run(() => services.assessments.submit(currentId, payload));
  }, [currentId, run]);

  if (!data) {
    return (
      <AppShell title="Assessment">
        {state.error ? <LoadError title="We could not load your assessment" error={state.error} onRetry={reload} /> : <LoadingState label="Loading your assessment…" />}
      </AppShell>
    );
  }

  if (current?.status === 'IN_PROGRESS') {
    return (
      <AppShell title="Assessment">
        <AssessmentQuiz key={current.id} assessment={current} submitting={busy} onSubmit={submit} />
      </AppShell>
    );
  }

  const awaitingApproval = data.units.filter((u) => !u.approved);
  const step = current ? 1 : awaitingApproval.length ? 2 : 0;

  return (
    <AppShell title="Assessment">
      <div className="space-y-6">
        <section className="hero-panel p-6 sm:p-8">
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {data.verified ? 'Add another course unit' : 'Get verified to teach'}
          </h2>
          <p className="mt-2 max-w-xl text-sm text-white/80 sm:text-base">
            Students want someone who teaches the way their lecturer does. Show that you can, whatever year you are in.
          </p>
          <ol className="mt-6 grid gap-3 md:grid-cols-3">
            {[
              { title: 'Upload your notes', text: 'The lecture notes you will teach from.' },
              { title: 'Take the quiz', text: `10 questions from your notes in ${data.minutes} minutes. Pass with ${data.passMark}%.` },
              { title: 'Get approved', text: 'An admin checks your notes and answers.' },
            ].map(({ title, text }, index) => {
              const here = index === step;
              const done = index < step;
              return (
                <li
                  key={title}
                  aria-current={here ? 'step' : undefined}
                  className={cn('flex gap-3 rounded-2xl border p-4', here ? 'border-volt-400/70 bg-black/30' : 'border-white/15 bg-black/15')}
                >
                  <span className={cn('num grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold', here || done ? 'bg-volt-400 text-black' : 'bg-white/15 text-white')}>
                    {done ? <Check className="h-4 w-4" aria-label="Done" /> : index + 1}
                  </span>
                  <span>
                    <span className="block font-semibold text-white">{title}</span>
                    <span className="mt-0.5 block text-sm text-white/75">{text}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        {data.simulated ? (
          <Alert tone="warning" title="Practice mode">
            AI is not connected here, so you get sample questions instead of questions from your notes.
          </Alert>
        ) : null}

        {awaitingApproval.length ? (
          <Alert tone="success" title="Passed: waiting for an admin">
            {awaitingApproval.map((u) => `${u.unit} (${u.score}%)`).join(', ')}. An admin will look at your answers next.
            {data.verified ? ' The score appears on your profile once approved.' : ' Meanwhile, make sure your profile and availability are complete.'}
          </Alert>
        ) : data.verified ? (
          <Alert tone="success" title="You are verified">Students can find and book you. You can be assessed in more course units below.</Alert>
        ) : null}

        {current ? (
          <CurrentStep current={current} minutes={data.minutes} busy={busy} run={run} onSubmit={submit} />
        ) : data.nextAttemptAt ? (
          <section className="glass flex items-start gap-4 p-6">
            <span className="icon-tile icon-tile-amber h-11 w-11 shrink-0"><Hourglass className="h-5 w-5" aria-hidden="true" /></span>
            <div>
              <h3 className="font-display text-lg font-bold text-white">You can try again soon</h3>
              <p className="mt-1 text-sm text-white/70">Your next attempt opens on {formatDateTime(data.nextAttemptAt)}, with new questions. Use the feedback below to prepare.</p>
            </div>
          </section>
        ) : (
          <NotesForm busy={busy} setBusy={setBusy} onReady={setData} />
        )}

        {data.history.length ? (
          <section className="space-y-4">
            <h3 className="font-display text-xl font-bold text-white">Your results</h3>
            {data.history.map((attempt) => <Result key={attempt.id} attempt={attempt} passMark={data.passMark} />)}
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}

function CurrentStep({ current, minutes, busy, run, onSubmit }: {
  current: Assessment;
  minutes: number;
  busy: boolean;
  run: (action: () => Promise<AssessmentOverview>) => Promise<void>;
  onSubmit: (payload: AssessmentAnswers) => void;
}) {
  if (current.status === 'PREPARING') {
    return <section className="glass p-6"><LoadingState label={`Writing your ${current.unit} quiz. This can take a minute or two…`} /></section>;
  }
  if (current.status === 'SUBMITTED') {
    return (
      <section className="glass p-6">
        <h3 className="font-display text-lg font-bold text-white">Your {current.unit} answers are saved</h3>
        <p className="mt-1 text-sm text-white/70">They have not been marked yet. You do not need to answer again.</p>
        <Button className="mt-4" leftIcon={RotateCcw} loading={busy} onClick={() => onSubmit({ answers: {}, tabSwitches: 0, pastes: 0 })}>Mark my answers</Button>
      </section>
    );
  }
  return (
    <section className="glass p-6">
      <h3 className="font-display text-xl font-bold text-white">Your {current.unit} quiz is ready</h3>
      <ul className="mt-4 space-y-2.5 text-sm text-white/75">
        <li className="flex gap-3"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-volt-400" aria-hidden="true" />10 questions from your notes in {minutes} minutes. The clock keeps running if you close the page.</li>
        <li className="flex gap-3"><ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-volt-400" aria-hidden="true" />Answer the way your lecturer taught it. Work alone, without notes or AI. Leaving the page and pasting answers are recorded for the admin.</li>
        <li className="flex gap-3"><RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-volt-400" aria-hidden="true" />If you do not pass, you can try again after 24 hours with new questions.</li>
      </ul>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button leftIcon={Play} loading={busy} onClick={() => run(() => services.assessments.start(current.id))}>Start the quiz</Button>
        <Button variant="ghost" disabled={busy} onClick={() => run(() => services.assessments.discard(current.id))}>Use different notes</Button>
      </div>
    </section>
  );
}

function NotesForm({ busy, setBusy, onReady }: { busy: boolean; setBusy: (busy: boolean) => void; onReady: (data: AssessmentOverview) => void }) {
  const [unit, setUnit] = useState('');
  const [notes, setNotes] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (unit.trim().length < 3) found['unit'] = 'Enter the course unit name.';
    const notesProblem = checkNotes(notes);
    if (notesProblem) found['notes'] = notesProblem;
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      onReady(await services.assessments.prepare(unit.trim(), notes));
    } catch (err) {
      const error = toAppError(err);
      setErrors(error.fieldErrors);
      if (!Object.keys(error.fieldErrors).length) setFailure(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="glass space-y-5 p-6">
      <h3 className="font-display text-xl font-bold text-white">Which unit do you want to teach?</h3>
      <Input
        label="Course unit"
        placeholder="e.g. Organic Chemistry"
        maxLength={120}
        required
        disabled={busy}
        value={unit}
        error={errors['unit']}
        onChange={(e) => setUnit(e.target.value)}
      />
      <NotesPicker files={notes} onChange={(files) => { setNotes(files); setErrors(({ notes: _cleared, ...rest }) => rest); }} error={errors['notes']} disabled={busy} />
      {failure ? <Alert tone="error">{failure}</Alert> : null}
      <Button type="submit" size="lg" leftIcon={Sparkles} loading={busy}>{busy ? 'Reading your notes…' : 'Prepare my quiz'}</Button>
      <p className="text-xs text-white/55">
        Takes a minute or two. AI reads your notes and marks your answers. Admins can see both; students only see your score.
      </p>
    </form>
  );
}

function Result({ attempt, passMark }: { attempt: Assessment; passMark: number }) {
  const passed = attempt.status === 'PASSED';
  return (
    <article className="glass p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="break-words font-display text-lg font-bold text-white">{attempt.unit}</h4>
          <p className="text-xs text-white/55">{attempt.finishedAt ? formatDateTime(attempt.finishedAt) : ''}</p>
        </div>
        <p className={cn('num font-display text-3xl font-extrabold', passed ? 'text-emerald-300' : 'text-amber-300')}>
          {attempt.score}%
          <span className="block text-right text-xs font-semibold">{passed ? 'Passed' : `Below ${passMark}%`}</span>
        </p>
      </div>
      {attempt.summary ? <p className="mt-3 text-sm text-white/75">{attempt.summary}</p> : null}
      {attempt.topicsToReview.length ? (
        <p className="mt-3 text-sm text-white/75"><span className="font-semibold text-white">Topics to review:</span> {attempt.topicsToReview.join(', ')}</p>
      ) : null}
      <ul className="mt-4 space-y-3">
        {attempt.writtenFeedback.map((w) => (
          <li key={w.prompt} className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm">
            <div className="flex justify-between gap-4">
              <p className="font-medium text-white">{w.prompt}</p>
              <span className="num shrink-0 font-semibold text-white/80">{w.marks}/{w.outOf}</span>
            </div>
            <p className="mt-1.5 text-white/65">{w.feedback}</p>
          </li>
        ))}
      </ul>
    </article>
  );
}
