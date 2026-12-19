import type { TutorSummary } from '@/types';

/** The tutor's quiz score in one unit, next to its name. */
export function UnitScore({ tutor, unit }: { tutor: TutorSummary; unit: string }) {
  const score = tutor.assessedUnits?.find((u) => u.unit === unit)?.score;
  if (score === undefined) return null;
  return (
    <span className="num font-bold text-emerald-300" title="Score in the Tutor UG quiz for this unit">
      <span className="sr-only">quiz score </span>{score}%
    </span>
  );
}
