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
      <span className="text-sm text-white/60">{label}</span>
      <span className={`text-sm font-bold ${highlight ? 'text-red-400' : 'text-white'}`}>{value}</span>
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
  const [preview, setPreview] = useState<CancelPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [view, setView] = useState<'penalty' | 'mutual'>('penalty');

  const isAccepted = session.status === 'ACCEPTED';
  const mutualPending = !!session.mutualCancelRequestedBy;

  // Fetch penalty preview when the dialog opens for an accepted session.
  // Reset form fields when the dialog closes.
  useEffect(() => {
    if (!open) {
      // Defer reset to after the closing animation so fields don't flash.
      const id = window.setTimeout(() => {
        setReason('');
        setNotes('');
        setView('penalty');
        setPreview(null);
      }, 200);
      return () => window.clearTimeout(id);
    }
    if (!isAccepted) return;
    let cancelled = false;
    setPreviewLoading(true);
    services.sessions.getCancelPreview(session.id)
      .then((data) => { if (!cancelled) setPreview(data); })
      .catch(() => { if (!cancelled) setPreview(null); })
      .finally(() => { if (!cancelled) setPreviewLoading(false); });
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
        <p className="text-sm text-white/70 mb-4">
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
        <div className="rounded-xl p-3 text-sm font-medium flex items-start gap-2"
          style={{ background: 'rgba(212,255,36,0.08)', border: '1px solid rgba(212,255,36,0.3)', color: '#D4FF24' }}>
          <Info className="h-4 w-4 mt-0.5 shrink-0" />
          The other party has already requested a mutual cancellation. You can accept it below with no penalty.
        </div>
      )}

      {previewLoading ? (
        <div className="h-24 animate-pulse rounded-xl" style={{ background: 'rgba(255,255,255,0.05)' }} />
      ) : preview ? (
        <div className="rounded-xl p-4 space-y-1" style={{ background: 'rgba(255,60,60,0.07)', border: '1px solid rgba(255,60,60,0.25)' }}>
          <p className="text-xs font-semibold uppercase tracking-wide text-white/40 mb-2">
            Session {TIER_LABEL[preview.tier] ?? preview.tier}
            {preview.isFirstTimeGrace && <span className="ml-2 text-[#D4FF24]">· First-time 50% grace applied</span>}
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
              <p className="text-xs text-white/40 mt-1">
                If your wallet balance is insufficient, the shortfall is recorded as a debt and deducted from your next earning.
              </p>
            </>
          )}
        </div>
      ) : null}

      <ReasonSelect value={reason} onChange={onReasonChange} />

      <div>
        <label className="block text-sm font-medium text-white/60 mb-1">Additional notes (optional)</label>
        <textarea
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          rows={2}
          placeholder="Let the other party know what happened…"
          className="w-full rounded-xl px-3 py-2 text-sm text-white placeholder-white/25 outline-none resize-none"
          style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}
        />
      </div>

      <button
        type="button"
        onClick={onRequestMutual}
        className="flex w-full items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition hover:opacity-80"
        style={{ background: 'rgba(21,88,201,0.15)', border: '1px solid rgba(21,88,201,0.35)', color: '#7eb3ff' }}
      >
        <HandshakeIcon className="h-4 w-4 shrink-0" />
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
      <div className="rounded-xl p-3 text-sm flex items-start gap-2"
        style={{ background: 'rgba(21,88,201,0.12)', border: '1px solid rgba(21,88,201,0.3)', color: '#7eb3ff' }}>
        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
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
      <label className="block text-sm font-medium text-white/60 mb-1">
        Reason for cancellation <span className="text-red-400">*</span>
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl px-3 py-2.5 text-sm text-white outline-none"
        style={{ background: '#1a2540', border: '1px solid rgba(255,255,255,0.15)', colorScheme: 'dark' }}
      >
        <option value="" disabled style={{ background: '#1a2540', color: 'rgba(255,255,255,0.4)' }}>Select a reason…</option>
        {CANCELLATION_REASONS.map((r) => (
          <option key={r.value} value={r.value} style={{ background: '#1a2540', color: '#fff' }}>{r.label}</option>
        ))}
      </select>
    </div>
  );
}
