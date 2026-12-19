import { incompleteMessage, vettingChecks, type VettingCheck } from '@/utils/tutorVetting';
import type { AssessedUnit } from '@/services/assessment.types';
import type { AdminUser } from '@/services/admin.types';

export interface TutorVetting {
  checks: VettingCheck[];
  missing: VettingCheck[];
  complete: boolean;
  /** Why "Verify" is disabled, or null when it can be pressed. */
  blockedReason: string | null;
  /** Units a verified tutor has passed that students cannot see yet. */
  unitsToApprove: AssessedUnit[];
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
    unitsToApprove: user.verified ? (user.tutor?.assessedUnits ?? []).filter((u) => !u.approved) : [],
    blockedReason: missing.length ? `${incompleteMessage(missing)} Request changes instead.` : null,
  };
}
