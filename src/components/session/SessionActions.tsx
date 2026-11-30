import { useState } from 'react';
import { Check, CheckCircle2, Star, X } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CancelDialog } from './CancelDialog';
import { useSessionMutations } from '@/hooks/useSessionMutations';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import type { Session } from '@/types';
import { getSessionActions } from '@/utils/sessionPermissions';

type PendingKind = 'reject' | 'complete' | 'cancel' | null;

export function SessionActions({
  session,
  onUpdated,
  compact = false,
}: {
  session: Session;
  onUpdated: (session: Session) => void;
  compact?: boolean;
}) {
  const toast = useToast();
  const { user } = useAuth();
  const [pending, setPending] = useState<PendingKind>(null);
  const { pendingAction, accept, reject, complete, cancel } = useSessionMutations(onUpdated);
  const [mutualLoading, setMutualLoading] = useState(false);

  const actions = getSessionActions(session, user);
  const size = compact ? 'sm' : 'md';
  const busy = pendingAction !== null || mutualLoading;

  const handleAccept = async () => {
    const updated = await accept(session);
    if (updated) toast.success('Booking accepted', 'The student has been notified.');
  };

  const handleReject = async () => {
    const updated = await reject(session);
    setPending(null);
    if (updated) toast.success('Request declined', 'The student has been notified.');
  };

  const handleComplete = async () => {
    const updated = await complete(session);
    setPending(null);
    if (updated) {
      if (updated.status === 'COMPLETED') {
        toast.success('Session completed', 'Both parties confirmed. The tutor has been paid.');
      } else {
        toast.success('Confirmation recorded', 'Waiting for the other party to confirm.');
      }
    }
  };

  const handleCancel = async (cancellationReason: string, notes: string) => {
    const updated = await cancel(session, notes || undefined, cancellationReason);
    setPending(null);
    if (updated) toast.success('Session cancelled');
  };

  const handleMutualCancel = async (cancellationReason: string) => {
    setMutualLoading(true);
    try {
      const updated = await services.sessions.requestMutualCancel(session.id, cancellationReason);
      onUpdated(updated);
      setPending(null);
      if (updated.status === 'CANCELLED') {
        toast.success('Session cancelled', 'Both parties agreed — full refund, no penalty.');
      } else {
        toast.success('Mutual cancel requested', 'The other party has 24 hours to agree.');
      }
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setMutualLoading(false);
    }
  };

  return (
    <>
      <div data-testid="session-actions" className="flex flex-wrap gap-2">
        {actions.canAccept && (
          <Button size={size} variant="success" leftIcon={Check}
            loading={pendingAction === 'accept'} disabled={busy} onClick={handleAccept}>
            Accept
          </Button>
        )}
        {actions.canReject && (
          <Button size={size} variant="outline" leftIcon={X}
            disabled={busy} onClick={() => setPending('reject')}>
            Decline
          </Button>
        )}
        {actions.canComplete && (
          <Button size={size} variant="success" leftIcon={CheckCircle2}
            loading={pendingAction === 'complete'} disabled={busy} onClick={() => setPending('complete')}>
            Confirm session happened
          </Button>
        )}
        {actions.canReview && (
          <ButtonLink to={`/sessions/${session.id}/feedback`} size={size} variant="primary" leftIcon={Star}>
            Leave a review
          </ButtonLink>
        )}
        {actions.canCancel && (
          <Button size={size} variant="ghost" disabled={busy} onClick={() => setPending('cancel')}>
            {session.mutualCancelRequestedBy ? 'Cancel / view mutual request' : 'Cancel session'}
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={pending === 'reject'}
        title="Decline this booking request?"
        description="The student will see that you are unavailable for this time. They can send another request later."
        confirmLabel="Decline request"
        confirmVariant="danger"
        loading={pendingAction === 'reject'}
        onConfirm={handleReject}
        onClose={() => setPending(null)}
      />

      <ConfirmDialog
        open={pending === 'complete'}
        title="Confirm this session took place?"
        description="Only confirm once the lesson has actually happened. Both you and the other party must confirm before TutorUG releases the payment."
        confirmLabel="Yes, it took place"
        confirmVariant="success"
        loading={pendingAction === 'complete'}
        onConfirm={handleComplete}
        onClose={() => setPending(null)}
      />

      <CancelDialog
        open={pending === 'cancel'}
        session={session}
        loading={pendingAction === 'cancel' || mutualLoading}
        onConfirm={handleCancel}
        onMutualCancel={handleMutualCancel}
        onClose={() => setPending(null)}
      />
    </>
  );
}
