import { useState } from 'react';
import { AlertTriangle, BadgeCheck, CheckCircle2, Download, XCircle } from 'lucide-react';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import type { AdminUser } from '@/services/admin.types';
import type { AdminAssessment } from '@/services/assessment.types';
import { toAppError } from '@/utils/apiError';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/format';
import { AdminButton, useAdminToast } from './ui';

const CARD = 'rounded-2xl border border-slate-200/70 bg-white p-5';
const LABEL = 'text-xs font-semibold uppercase tracking-wider text-slate-500';

/** One tutor's passed units, each approved or rejected on its own, and every attempt. */
export function AssessmentPanel({ user, onChanged }: { user: AdminUser; onChanged: (message: string) => void }) {
  const { data, error, loading, reload } = useAsyncData(() => services.admin.listAssessments(user.id), [user.id]);
  const { toast } = useAdminToast();
  const [busy, setBusy] = useState<string | null>(null);
  const units = user.tutor?.assessedUnits ?? [];

  const decide = async (unit: string, approved: boolean) => {
    setBusy(`${unit}-${approved}`);
    try {
      await services.admin.decideTutorUnit(user.id, unit, approved);
      onChanged(approved ? `Students can now book ${user.fullName} for ${unit}.` : `${unit} rejected. ${user.fullName} needs a new quiz to teach it.`);
    } catch (err) {
      toast(toAppError(err).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className={CARD} aria-label="Assessment">
      {units.length ? (
        <div className="mb-5">
          <h4 className={LABEL}>Passed units</h4>
          <ul className="mt-2 divide-y divide-slate-100">
            {units.map((u) => {
              const live = user.verified && u.approved;
              return (
                <li key={u.unit} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="font-semibold text-slate-900">{u.unit}</span> <span className="tabular-nums text-slate-600">{u.score}%</span>
                    <span className={cn('block text-xs', live ? 'text-emerald-700' : 'text-amber-700')}>
                      {live ? 'Students can book this' : user.verified ? 'Waiting for your approval' : 'Approved when you verify the tutor'}
                    </span>
                  </span>
                  {user.verified && !u.approved ? (
                    <AdminButton size="sm" variant="primary" icon={BadgeCheck} loading={busy === `${u.unit}-true`} disabled={!!busy} aria-label={`Approve ${u.unit}`} onClick={() => decide(u.unit, true)}>Approve</AdminButton>
                  ) : null}
                  <AdminButton size="sm" variant="ghost" icon={XCircle} loading={busy === `${u.unit}-false`} disabled={!!busy} aria-label={`${live ? 'Remove' : 'Reject'} ${u.unit}`} onClick={() => decide(u.unit, false)}>{live ? 'Remove' : 'Reject'}</AdminButton>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <h4 className={cn(LABEL, 'mb-3')}>Quiz attempts</h4>
      {error ? (
        <p className="text-sm text-rose-700">{error.message} <button type="button" className="font-medium underline" onClick={reload}>Retry</button></p>
      ) : loading && !data ? (
        <p className="text-sm text-slate-500">Loading attempts…</p>
      ) : !data?.length ? (
        <p className="text-sm text-slate-500">No recorded attempts.</p>
      ) : (
        <ul className="space-y-3">
          {data.map((a, i) => <Attempt key={a.id} attempt={a} defaultOpen={i === 0} />)}
        </ul>
      )}
    </section>
  );
}

function Attempt({ attempt: a, defaultOpen }: { attempt: AdminAssessment; defaultOpen: boolean }) {
  const { toast } = useAdminToast();
  const [downloading, setDownloading] = useState<string | null>(null);

  const download = async (file: AdminAssessment['notes'][number]) => {
    setDownloading(file.id);
    try {
      const url = URL.createObjectURL(await services.admin.downloadAssessmentDocument(file.id));
      const link = document.createElement('a');
      link.href = url;
      link.download = file.fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      toast(toAppError(err).message, 'error');
    } finally {
      setDownloading(null);
    }
  };

  const signals = [
    a.tabSwitches ? `Left the page ${a.tabSwitches} time${a.tabSwitches === 1 ? '' : 's'}` : null,
    a.pastes ? `Pasted into an answer ${a.pastes} time${a.pastes === 1 ? '' : 's'}` : null,
  ].filter((s): s is string => !!s);
  const correct = a.choices.filter((c) => c.chosen === c.correct).length;

  return (
    <li>
      <details open={defaultOpen} className="rounded-xl border border-slate-200/80 p-3">
        <summary className="cursor-pointer text-sm font-semibold text-slate-900">
          {a.unit}
          <span className={cn('ml-2 tabular-nums', a.status === 'PASSED' ? 'text-emerald-700' : a.status === 'FAILED' ? 'text-rose-700' : 'text-slate-500')}>
            {a.score === null ? (a.status === 'SUBMITTED' ? 'Waiting to be marked' : 'In progress') : `${a.score}% · ${a.status === 'PASSED' ? 'Passed' : 'Failed'}`}
          </span>
          {a.simulated ? <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">Simulated marking</span> : null}
        </summary>
        <div className="mt-3 space-y-4 text-sm text-slate-700">
          <p className="text-xs text-slate-500">
            {formatDateTime(a.finishedAt ?? a.createdAt)}{a.minutesTaken !== null ? ` · took ${a.minutesTaken} min` : ''}
          </p>

          <div>
            <p className={LABEL}>Lecture notes</p>
            <p className="mt-1 text-xs text-slate-500">Check that these are a lecturer’s notes for this unit, not AI or textbook text.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {a.notes.map((file) => (
                <AdminButton key={file.id} size="sm" icon={Download} loading={downloading === file.id} onClick={() => download(file)}>
                  <span className="max-w-56 truncate">{file.fileName}</span>
                </AdminButton>
              ))}
            </div>
          </div>

          {signals.length ? (
            <div className="rounded-lg bg-amber-50 p-3 text-amber-950">
              <p className="flex items-center gap-1.5 text-xs font-semibold"><AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />Worth a look (not proof of cheating)</p>
              <ul className="mt-1 list-disc pl-5 text-xs">{signals.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          ) : null}

          <div>
            <p className={LABEL}>Written answers</p>
            <ul className="mt-2 space-y-3">
              {a.written.map((w) => (
                <li key={w.prompt} className="rounded-lg bg-slate-50 p-3">
                  <p className="flex justify-between gap-3 font-medium text-slate-900"><span>{w.prompt}</span>{w.marks !== null ? <span className="shrink-0 tabular-nums">{w.marks}/{w.outOf}</span> : null}</p>
                  <p className="text-xs text-slate-500">From: {w.source}</p>
                  <p className="mt-1 whitespace-pre-line break-words">{w.answer || <em className="text-slate-400">No answer</em>}</p>
                  {w.feedback ? <p className="mt-2 text-xs text-slate-500">Marker: {w.feedback}</p> : null}
                </li>
              ))}
            </ul>
          </div>

          <details>
            <summary className="cursor-pointer text-xs font-semibold text-slate-600">Multiple choice: {correct} of {a.choices.length} correct</summary>
            <ul className="mt-2 space-y-2">
              {a.choices.map((c) => {
                const ok = c.chosen === c.correct;
                const Icon = ok ? CheckCircle2 : XCircle;
                return (
                  <li key={c.prompt} className="flex gap-2 text-xs">
                    <Icon className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', ok ? 'text-emerald-600' : 'text-rose-500')} aria-label={ok ? 'Correct' : 'Wrong'} />
                    <span>{c.prompt} <span className="text-slate-500">Chose: {c.chosen === null ? 'nothing' : c.options[c.chosen]}{ok ? '' : `. Correct: ${c.options[c.correct]}`}. From: {c.source}</span></span>
                  </li>
                );
              })}
            </ul>
          </details>
        </div>
      </details>
    </li>
  );
}
