import { useState } from 'react';
import { Flag } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Textarea } from '@/components/ui/Form';
import { useToast } from '@/context/ToastContext';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import type { Session } from '@/types';
import { isPast } from '@/utils/sessionPermissions';

const MIN_LENGTH = 10;
const MAX_LENGTH = 1000;

/**
 * "Report a problem" for an accepted session whose start time has passed:
 * the fee stays in escrow and automatic payout is paused until an admin
 * reviews it. Renders nothing when a dispute is not possible.
 */
export function DisputeButton({
  session,
  onUpdated,
}: {
  session: Session;
  onUpdated: (session: Session) => void;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (session.status !== 'ACCEPTED' || !isPast(session)) return null;

  const submit = async () => {
    const text = reason.trim();
    if (text.length < MIN_LENGTH) {
      setError(`Tell us what went wrong (at least ${MIN_LENGTH} characters).`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = await services.sessions.raiseDispute(session.id, text);
      onUpdated(updated);
      setOpen(false);
      toast.success('Problem reported', 'The fee stays in escrow while the Tutor UG team reviews it.');
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button variant="ghost" size="sm" leftIcon={Flag} onClick={() => setOpen(true)}>
        Report a problem
      </Button>
      <Dialog
        open={open}
        onClose={() => (submitting ? undefined : setOpen(false))}
        title="Report a problem with this session"
        description="Use this if the session did not happen as agreed — for example, the other person did not show up but confirmed anyway. Payment is paused until an admin reviews what happened."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={submitting}>
              Keep session
            </Button>
            <Button onClick={submit} loading={submitting}>
              Submit report
            </Button>
          </>
        }
      >
        <Textarea
          label="What went wrong?"
          value={reason}
          maxLength={MAX_LENGTH}
          rows={5}
          error={error ?? undefined}
          hint={`${reason.trim().length}/${MAX_LENGTH} characters`}
          onChange={(event) => setReason(event.target.value)}
        />
      </Dialog>
    </>
  );
}
