import { services } from '@/services';
import { formatUGX } from '@/utils/format';
import type { AdminSession } from '@/services/admin.types';
import type { DisputeOutcome } from '@/services/types';
import { useAdminToast } from './ui';
import { ReasonModal } from './OpsKit';

/** Pay the tutor / refund the student for a DISPUTED session. The note is optional. */
export function ResolveDisputeModal({
  pending,
  onClose,
  onDone,
}: {
  pending: { session: AdminSession; outcome: DisputeOutcome } | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { toast } = useAdminToast();
  if (!pending) return null;
  const { session, outcome } = pending;
  const payTutor = outcome === 'PAY_TUTOR';
  const net = (session.fee ?? 0) - session.platformFee;
  return (
    <ReasonModal
      open
      variant="primary"
      title={payTutor ? 'Pay the tutor?' : 'Refund the student?'}
      description={
        payTutor
          ? `${session.tutor.fullName} receives ${formatUGX(net)} (${formatUGX(session.fee)} minus the ${formatUGX(session.platformFee)} platform fee) and the session is marked completed.`
          : `${session.student.fullName} gets the full ${formatUGX(session.fee)} back with no penalty, and the session is cancelled.`
      }
      confirmLabel={payTutor ? 'Pay tutor' : 'Refund student'}
      reasonLabel="Note for the record"
      placeholder="Shown to both people, e.g. what you found in the chat."
      reasonRequired={false}
      onClose={onClose}
      onConfirm={async (note) => {
        await services.admin.resolveDispute(session.id, outcome, note || undefined);
        toast(payTutor ? `Dispute resolved — ${session.tutor.fullName} has been paid.` : `Dispute resolved — ${session.student.fullName} was refunded in full.`, 'success');
        onDone();
      }}
    />
  );
}

/** Admin cancel for REQUESTED / ACCEPTED sessions: full refund, nobody is penalised. */
export function CancelSessionModal({
  session,
  onClose,
  onDone,
}: {
  session: AdminSession | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { toast } = useAdminToast();
  if (!session) return null;
  return (
    <ReasonModal
      open
      title="Cancel this session and refund?"
      description={`${session.student.fullName} gets the full ${formatUGX(session.fee)} back from escrow. Nobody is penalised, and both people are notified with your reason.`}
      confirmLabel="Cancel & refund"
      placeholder="e.g. Tutor unreachable, duplicate booking…"
      onClose={onClose}
      onConfirm={async (reason) => {
        await services.admin.cancelSession(session.id, reason);
        toast(`Session cancelled — ${session.student.fullName} was refunded.`, 'success');
        onDone();
      }}
    />
  );
}
