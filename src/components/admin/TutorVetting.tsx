import { useState } from 'react';
import { AlertTriangle, BadgeCheck, CheckCircle2, CircleAlert, MessageSquareWarning, XCircle } from 'lucide-react';
import { cn } from '@/utils/cn';
import { toAppError } from '@/utils/apiError';
import { formatDate, formatRelative } from '@/utils/format';
import { suggestedChangesNote } from '@/utils/tutorVetting';
import { tutorVetting, type TutorVetting } from './vetting';
import type { AdminUser } from '@/services/admin.types';
import { services } from '@/services';
import { AdminButton, AdminModal } from './ui';
import { useStableClose } from './OpsLib';

const CHIP = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

/** "Ready to verify" / "Incomplete — N missing" / "Changes requested 3 Dec". */
export function VettingStatus({ user, vetting }: { user: AdminUser; vetting: TutorVetting }) {
  if (user.vettingNote && !user.verified) {
    return (
      <span className={cn(CHIP, 'bg-orange-50 text-orange-800 ring-orange-200')}>
        <MessageSquareWarning className="h-3 w-3" aria-hidden="true" />
        Changes requested{user.vettingNoteAt ? ` ${formatDate(user.vettingNoteAt)}` : ''}
      </span>
    );
  }
  if (!vetting.complete) {
    return (
      <span className={cn(CHIP, 'bg-amber-50 text-amber-800 ring-amber-200')}>
        <CircleAlert className="h-3 w-3" aria-hidden="true" />
        Incomplete — {vetting.missing.length} {vetting.missing.length === 1 ? 'item' : 'items'} missing
      </span>
    );
  }
  return (
    <span className={cn(CHIP, 'bg-emerald-50 text-emerald-700 ring-emerald-200')}>
      <BadgeCheck className="h-3 w-3" aria-hidden="true" />
      Ready to verify
    </span>
  );
}

/** Small warning for verified tutors whose profile has since become incomplete. */
export function IncompleteWarning({ vetting }: { vetting: TutorVetting }) {
  if (vetting.complete) return null;
  return (
    <span
      className={cn(CHIP, 'bg-amber-50 text-amber-800 ring-amber-200')}
      title={`Missing: ${vetting.missing.map((m) => m.missingPhrase).join(', ')}`}
    >
      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
      Profile incomplete
      <span className="sr-only">: missing {vetting.missing.map((m) => m.missingPhrase).join(', ')}</span>
    </span>
  );
}

/** Tick/cross list of the verification requirements. */
export function VettingChecklist({ vetting, columns = 2, className }: { vetting: TutorVetting; columns?: 1 | 2; className?: string }) {
  return (
    <ul className={cn('grid gap-1.5', columns === 2 && 'sm:grid-cols-2', className)} aria-label="Verification checklist">
      {vetting.checks.map((c) => (
        <li
          key={c.key}
          className={cn(
            'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs',
            c.ok ? 'bg-emerald-50/60 text-slate-700' : 'bg-rose-50/70 text-rose-900',
          )}
        >
          {c.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1">
            <span className="font-medium">{c.label}</span>
            <span className="sr-only">{c.ok ? ': done' : ': missing'}</span>
          </span>
          <span className={cn('shrink-0 tabular-nums', c.ok ? 'text-slate-500' : 'text-rose-700')}>{c.detail}</span>
        </li>
      ))}
    </ul>
  );
}

/** The last "changes requested" note, if one is outstanding. */
export function VettingNoteCallout({ user, className }: { user: AdminUser; className?: string }) {
  if (!user.vettingNote || user.verified) return null;
  return (
    <div className={cn('rounded-xl border border-orange-200 bg-orange-50/70 p-3 text-xs text-orange-950', className)}>
      <p className="flex items-center gap-1.5 font-semibold">
        <MessageSquareWarning className="h-3.5 w-3.5 text-orange-600" aria-hidden="true" />
        Changes requested {user.vettingNoteAt ? formatRelative(user.vettingNoteAt) || formatDate(user.vettingNoteAt) : ''}
      </p>
      <p className="mt-1 whitespace-pre-line leading-relaxed">{user.vettingNote}</p>
    </div>
  );
}

/**
 * Ask a tutor to fix their profile. The note is required and pre-filled
 * from whatever the checklist says is missing.
 */
export function RequestChangesModal({
  user,
  onClose,
  onDone,
}: {
  user: AdminUser;
  onClose: () => void;
  onDone: (updated: AdminUser) => void;
}) {
  const vetting = tutorVetting(user);
  const [note, setNote] = useState(() => suggestedChangesNote(vetting.missing));
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const safeClose = useStableClose(onClose, submitting);
  const length = note.trim().length;
  const validation = length < 3 ? 'Write a note of at least 3 characters.' : length > 500 ? 'Keep the note under 500 characters.' : null;

  const submit = async () => {
    setTouched(true);
    if (validation) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await services.admin.requestTutorChanges(user.id, note.trim());
      onDone(updated);
    } catch (err) {
      setError(toAppError(err).message);
      setSubmitting(false);
    }
  };

  const addLine = (text: string) => setNote((prev) => (prev.trim() ? `${prev.trimEnd()}\n• ${text}` : `• ${text}`));

  return (
    <AdminModal
      open
      onClose={safeClose}
      icon={MessageSquareWarning}
      tone="amber"
      title={`Request changes from ${user.fullName}`}
      description={
        user.verified
          ? 'They are emailed this note. Their verified badge and any featured spot are removed until you verify them again.'
          : 'They are emailed this note and stay in the queue until you verify them.'
      }
      footer={
        <>
          <AdminButton onClick={onClose} disabled={submitting}>Go back</AdminButton>
          <AdminButton variant="primary" loading={submitting} onClick={submit}>Send request</AdminButton>
        </>
      }
    >
      {vetting.missing.length ? (
        <div className="mb-3">
          <p className="text-xs font-medium text-slate-500">Missing from the profile — click to add to the note</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {vetting.missing.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => addLine(m.suggestion)}
                className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 hover:border-rose-300"
              >
                <XCircle className="h-3 w-3" aria-hidden="true" />
                {m.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="mb-3 rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-800">
          The profile meets every requirement — say what else needs fixing (photo, wording, units…).
        </p>
      )}
      <label className="block text-sm font-medium text-slate-900">
        Note to the tutor <span className="text-rose-600" aria-hidden="true">*</span>
        <textarea
          className="admin-input mt-1.5 h-36 resize-y py-2 text-sm"
          maxLength={500}
          value={note}
          required
          placeholder="e.g. Please add a clear profile photo and say which units you teach."
          aria-invalid={touched && !!validation}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <div className="mt-1 flex justify-between gap-3 text-xs">
        <span className="text-rose-600">{touched && validation ? validation : ''}</span>
        <span className="tabular-nums text-slate-400">{note.length}/500</span>
      </div>
      {error ? <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
    </AdminModal>
  );
}
