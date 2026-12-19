import { incompleteMessage, vettingChecks, type VettingCheck } from '@/utils/tutorVetting';
import type { AdminUser } from '@/services/admin.types';

export interface TutorVetting {
  checks: VettingCheck[];
  missing: VettingCheck[];
  complete: boolean;
  /** Why "Verify" is disabled, or null when it can be pressed. */
  blockedReason: string | null;
  /** A verified tutor has passed another unit that students cannot see yet. */
  hasUnitToApprove: boolean;
}

export function tutorVetting(user: AdminUser): TutorVetting {
  const checks = vettingChecks({
    bio: user.bio,
    subjects: user.tutor?.subjects,
    hourlyRate: user.tutor?.hourlyRate,
    availableDays: user.tutor?.availableDays,
    assessedUnits: user.tutor?.assessedUnits,
  });
  const missing = checks.filter((c) => !c.ok);
  return {
    checks,
    missing,
    complete: missing.length === 0,
    hasUnitToApprove: user.verified && (user.tutor?.assessedUnits ?? []).some((u) => !u.approved),
    blockedReason: missing.length ? `${incompleteMessage(missing)} Request changes instead.` : null,
  };
}
