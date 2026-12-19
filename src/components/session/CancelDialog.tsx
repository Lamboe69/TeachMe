import { useEffect, useState } from 'react';
import { AlertTriangle, HandshakeIcon, Info } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { services } from '@/services';
import { formatUGX } from '@/utils/format';
import type { CancelPreview, Session } from '@/types';

const CANCELLATION_REASONS = [
  { value: 'SCHEDULING_CONFLICT', label: 'Scheduling conflict' },
  { value: 'EMERGENCY', label: 'Personal emergency' },
  { value: 'ILLNESS', label: 'Illness' },
  { value: 'TUTOR_NOT_PREPARED', label: 'Tutor not prepared' },
  { value: 'STUDENT_NOT_PREPARED', label: 'Student not prepared' },
  { value: 'FOUND_ANOTHER_TUTOR', label: 'Found another tutor' },
  { value: 'TECHNICAL_ISSUE', label: 'Technical / connectivity issue' },
  { value: 'OTHER', label: 'Other' },
] as const;

const TIER_LABEL: Record<string, string> = {
  FAR:   'More than 24 hours away',
  MID:   '6 – 24 hours away',
  CLOSE: 'Less than 6 hours away',
};

function PenaltyRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-sm text-white/65">{label}</span>
      <span className={`num text-sm font-bold ${highlight ? 'text-rose-300' : 'text-white'}`}>{value}</span>
    </div>
  );
}

export function CancelDialog({
  open,
  session,
  loading,
  onConfirm,
  onMutualCancel,
  onClose,
}: {
  open: boolean;
  session: Session;
  loading: boolean;
  onConfirm: (reason: string, notes: string) => void;
  onMutualCancel: (reason: string) => void;
  onClose: () => void;
}) {
  // The preview is tagged with the session it belongs to, so "loading" is
  // derived during render instead of being toggled from inside the effect.
  const [previewResult, setPreviewResult] = useState<{ sessionId: string; data: CancelPreview | null } | null>(null);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [view, setView] = useState<'penalty' | 'mutual'>('penalty');

  const isAccepted = session.status === 'ACCEPTED';
  const mutualPending = !!session.mutualCancelRequestedBy;
  const preview = previewResult?.data ?? null;
  const previewLoading = open && isAccepted && previewResult?.sessionId !== session.id;

  // Fetch penalty preview when the dialog opens for an accepted session.
  // Reset form fields when the dialog closes.
  useEffect(() => {
    if (!open) {
      // Defer reset to after the closing animation so fields don't flash.
      const id = window.setTimeout(() => {
        setReason('');
        setNotes('');
        setView('penalty');
        setPreviewResult(null);
      }, 200);
      return () => window.clearTimeout(id);
    }
    if (!isAccepted) return;
    let cancelled = false;
    const sessionId = session.id;
    services.sessions.getCancelPreview(sessionId)
      .then((data) => { if (!cancelled) setPreviewResult({ sessionId, data }); })
      .catch(() => { if (!cancelled) setPreviewResult({ sessionId, data: null }); });
    return () => { cancelled = true; };
  }, [open, session.id, isAccepted]);

  const canConfirm = reason !== '';

  // ── REQUESTED session — simple dialog, no penalty ──────────────────────────
  if (!isAccepted) {
    return (
      <Dialog
        open={open}
        onClose={loading ? () => undefined : onClose}
        title="Cancel this session?"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={onClose} disabled={loading}>Keep session</Button>
            <Button variant="danger" onClick={() => onConfirm(reason || 'OTHER', notes)}
              loading={loading} disabled={!canConfirm}>
              Yes, cancel
            </Button>
          </>
        }
      >
        <p className="mb-4 text-sm text-white/70">
          This session hasn't been accepted yet, so no penalty applies. Your full fee will be refunded immediately.
        </p>
        <ReasonSelect value={reason} onChange={setReason} />
      </Dialog>
    );
  }

  // ── ACCEPTED session ───────────────────────────────────────────────────────
  return (
    <Dialog
      open={open}
      onClose={loading ? () => undefined : onClose}
      title={view === 'mutual' ? 'Request mutual cancellation' : '⚠️ Cancellation charge applies'}
      size="sm"
      footer={
        view === 'mutual' ? (
          <>
            <Button variant="outline" onClick={() => setView('penalty')} disabled={loading}>Back</Button>
            <Button variant="primary" onClick={() => onMutualCancel(reason || 'MUTUAL_AGREEMENT')}
              loading={loading} disabled={!canConfirm}>
              Send mutual cancel request
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={onClose} disabled={loading}>Keep session</Button>
            <Button variant="danger"
              onClick={() => onConfirm(reason, notes)}
              loading={loading}
              disabled={!canConfirm || previewLoading}
            >
              {preview
                ? `Cancel — lose ${formatUGX(preview.cancellingRole === 'TUTOR' ? preview.tutorDebitAmount : preview.penaltyAmount)}`
                : 'Cancel session'}
            </Button>
          </>
        )
      }
    >
      {view === 'penalty' ? (
        <PenaltyView
          preview={preview}
          previewLoading={previewLoading}
          reason={reason}
          notes={notes}
          mutualPending={mutualPending}
          onReasonChange={setReason}
          onNotesChange={setNotes}
          onRequestMutual={() => setView('mutual')}
        />
      ) : (
        <MutualView reason={reason} onReasonChange={setReason} />
      )}
    </Dialog>
  );
}

function PenaltyView({
  preview, previewLoading, reason, notes, mutualPending,
  onReasonChange, onNotesChange, onRequestMutual,
}: {
  preview: CancelPreview | null;
  previewLoading: boolean;
  reason: string;
  notes: string;
  mutualPending: boolean;
  onReasonChange: (v: string) => void;
  onNotesChange: (v: string) => void;
  onRequestMutual: () => void;
}) {
  return (
    <div className="space-y-4">
      {mutualPending && (
        <div className="flex items-start gap-2 rounded-xl border border-volt-400/30 bg-volt-400/[0.08] p-3 text-sm font-medium text-volt-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          The other party has already requested a mutual cancellation. You can accept it below with no penalty.
        </div>
      )}

      {previewLoading ? (
        <div className="shimmer h-24 rounded-xl" />
      ) : preview ? (
        <div className="space-y-1 rounded-2xl border border-rose-300/25 bg-gradient-to-br from-rose-400/[0.10] to-rose-400/[0.02] p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/55">
            Session {TIER_LABEL[preview.tier] ?? preview.tier}
            {preview.isFirstTimeGrace && <span className="ml-2 text-volt-400">· First-time 50% grace applied</span>}
          </p>

          {preview.cancellingRole === 'STUDENT' ? (
            <>
              <PenaltyRow label="Session fee" value={formatUGX(preview.sessionFee)} />
              <PenaltyRow label="You get back" value={formatUGX(preview.refundToStudent)} />
              <PenaltyRow label="Tutor compensation" value={formatUGX(preview.compensationToTutor)} />
              <PenaltyRow label="TutorUG fee" value={formatUGX(preview.platformCut)} />
              <div className="border-t border-white/10 mt-2 pt-2">
                <PenaltyRow label="You will lose" value={formatUGX(preview.penaltyAmount)} highlight />
              </div>
            </>
          ) : (
            <>
              <PenaltyRow label="Student refund (full)" value={formatUGX(preview.refundToStudent)} />
              <div className="border-t border-white/10 mt-2 pt-2">
                <PenaltyRow label="Penalty charged to you" value={formatUGX(preview.tutorDebitAmount)} highlight />
              </div>
              <p className="mt-1 text-xs text-white/55">
                If your wallet balance is insufficient, the shortfall is recorded as a debt and deducted from your next earning.
              </p>
            </>
          )}
        </div>
      ) : null}

      <ReasonSelect value={reason} onChange={onReasonChange} />

      <div>
        <label htmlFor="cancel-notes" className="mb-1.5 block text-sm font-medium text-white/75">Additional notes (optional)</label>
        <textarea
          id="cancel-notes"
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          rows={2}
          placeholder="Let the other party know what happened…"
          className="field-dark resize-none text-sm"
        />
      </div>

      <button
        type="button"
        onClick={onRequestMutual}
        className="flex w-full items-center gap-3 rounded-xl border border-cobalt-400/35 bg-cobalt-500/15 px-4 py-3 text-left text-sm font-semibold text-cobalt-100 transition hover:border-cobalt-400/60 hover:bg-cobalt-500/25"
      >
        <span className="icon-tile icon-tile-cobalt h-8 w-8 rounded-lg">
          <HandshakeIcon className="h-4 w-4" aria-hidden="true" />
        </span>
        {mutualPending
          ? 'Accept mutual cancellation (no penalty for either party)'
          : 'Request mutual cancellation instead (no penalty if both agree)'}
      </button>
    </div>
  );
}

function MutualView({ reason, onReasonChange }: { reason: string; onReasonChange: (v: string) => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-xl border border-cobalt-400/30 bg-cobalt-500/15 p-3 text-sm text-cobalt-100">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          A mutual cancellation request will be sent to the other party. If they agree within 24 hours,
          the session is cancelled with a <strong>full refund and no penalty</strong> for either side.
          If they don't respond, the request expires and no action is taken.
        </span>
      </div>
      <ReasonSelect value={reason} onChange={onReasonChange} />
    </div>
  );
}

function ReasonSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor="cancel-reason" className="mb-1.5 block text-sm font-medium text-white/75">
        Reason for cancellation <span className="text-red-400" aria-hidden="true">*</span>
      </label>
      <select
        id="cancel-reason"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="field-dark text-sm [color-scheme:dark]"
      >
        <option value="" disabled style={{ background: '#1a2540', color: 'rgba(255,255,255,0.4)' }}>Select a reason…</option>
        {CANCELLATION_REASONS.map((r) => (
          <option key={r.value} value={r.value} style={{ background: '#1a2540', color: '#fff' }}>{r.label}</option>
        ))}
      </select>
    </div>
  );
}
