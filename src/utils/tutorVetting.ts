import type { AssessedUnit } from '@/services/assessment.types';

/**
 * Tutor profile completeness — the same rule the API enforces before an admin
 * can verify a tutor (see POST /api/admin/users/{id}/verify).
 */

export const MIN_BIO_LENGTH = 40;

export type VettingCheckKey = 'bio' | 'subjects' | 'rate' | 'availability' | 'assessment';

export interface VettingCheck {
  key: VettingCheckKey;
  /** Short checklist label, e.g. "Bio (40+ characters)". */
  label: string;
  ok: boolean;
  /** Detail shown next to the check, e.g. "12 / 40 characters". */
  detail: string;
  /** The phrase the API uses in "Profile incomplete: …". */
  missingPhrase: string;
  /** A ready-to-send line for a "changes requested" note. */
  suggestion: string;
}

export interface VettingInput {
  bio: string | null | undefined;
  subjects: string[] | null | undefined;
  hourlyRate: number | null | undefined;
  availableDays: number | null | undefined;
  /** Units passed in the entrance assessment. */
  assessedUnits: AssessedUnit[] | null | undefined;
}

export function vettingChecks(input: VettingInput): VettingCheck[] {
  const bioLength = (input.bio ?? '').trim().length;
  const subjects = (input.subjects ?? []).filter((s) => s.trim().length > 0).length;
  const rate = Number(input.hourlyRate ?? 0);
  const units = input.assessedUnits ?? [];
  const best = [...units].sort((a, b) => b.score - a.score)[0];
  const days = Number(input.availableDays ?? 0);
  return [
    {
      key: 'bio',
      label: `Bio (${MIN_BIO_LENGTH}+ characters)`,
      ok: bioLength >= MIN_BIO_LENGTH,
      detail: bioLength === 0 ? 'Empty' : `${bioLength} characters`,
      missingPhrase: `a bio of at least ${MIN_BIO_LENGTH} characters`,
      suggestion: `Write a bio of at least ${MIN_BIO_LENGTH} characters: what you study, which units you can teach and how you explain them.`,
    },
    {
      key: 'subjects',
      label: 'At least one subject',
      ok: subjects > 0,
      detail: subjects === 0 ? 'None listed' : `${subjects} listed`,
      missingPhrase: 'at least one subject',
      suggestion: 'Add the subjects you can teach so students can find you.',
    },
    {
      key: 'rate',
      label: 'Hourly rate set',
      ok: Number.isFinite(rate) && rate > 0,
      detail: rate > 0 ? `UGX ${Math.round(rate).toLocaleString('en-US')}` : 'Not set',
      missingPhrase: 'an hourly rate',
      suggestion: 'Set your hourly rate.',
    },
    {
      key: 'availability',
      label: 'Weekly availability',
      ok: days > 0,
      detail: days > 0 ? `${days} day${days === 1 ? '' : 's'} a week` : 'No days open',
      missingPhrase: 'weekly availability',
      suggestion: 'Open at least one day in your weekly availability so students can book you.',
    },
    {
      key: 'assessment',
      label: 'Passed assessment',
      ok: units.length > 0,
      detail: best ? `${best.score}% in ${best.unit}${units.length > 1 ? ` +${units.length - 1} more` : ''}` : 'Not passed yet',
      missingPhrase: 'a passed course unit assessment',
      suggestion: 'Take and pass the short assessment for a course unit you want to teach.',
    },
  ];
}

export function missingChecks(input: VettingInput): VettingCheck[] {
  return vettingChecks(input).filter((check) => !check.ok);
}

export function isProfileComplete(input: VettingInput): boolean {
  return missingChecks(input).length === 0;
}

/** Same wording as the API's 400 message. */
export function incompleteMessage(missing: VettingCheck[]): string {
  return `Profile incomplete: ${missing.map((m) => m.missingPhrase).join(', ')}.`;
}

/** Pre-filled "changes requested" note listing what is missing. */
export function suggestedChangesNote(missing: VettingCheck[]): string {
  if (missing.length === 0) return '';
  return [
    'Thanks for joining Tutor UG! Before we can verify your profile, please:',
    ...missing.map((m) => `• ${m.suggestion}`),
  ].join('\n');
}
