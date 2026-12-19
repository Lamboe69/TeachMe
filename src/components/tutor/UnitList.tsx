import { BadgeCheck, Circle, Hourglass, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { UnitStatus } from '@/services/assessment.types';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/format';

const STATUS = {
  VERIFIED: { icon: BadgeCheck, tone: 'text-emerald-300', text: 'Verified. Students can book you.' },
  WAITING: { icon: Hourglass, tone: 'text-amber-300', text: 'Passed. Waiting for an admin.' },
  NOT_PASSED: { icon: Circle, tone: 'text-white/50', text: 'Hidden from students until you pass its quiz.' },
  REJECTED: { icon: XCircle, tone: 'text-rose-300', text: 'Not approved by an admin. Take a new quiz with fuller lecture notes.' },
} as const;

/** Every course unit the tutor teaches and whether students can book it. */
export function UnitList({ units, canStart, onTake }: {
  units: UnitStatus[];
  /** False while another quiz is open. */
  canStart: boolean;
  onTake: (unit: string) => void;
}) {
  return (
    <section className="glass p-6">
      <h3 className="font-display text-xl font-bold text-white">Your course units</h3>
      <p className="mt-1 text-sm text-white/65">Each unit has its own quiz. Get verified in as many as you understand.</p>
      <ul className="mt-4 divide-y divide-white/10" aria-label="Your course units">
        {units.map(({ unit, status, score, nextAttemptAt }) => {
          const { icon: Icon, tone, text } = STATUS[status];
          const open = status === 'NOT_PASSED' || status === 'REJECTED';
          return (
            <li key={unit} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 last:pb-0">
              <Icon className={cn('h-5 w-5 shrink-0', tone)} aria-hidden="true" />
              <div className="min-w-0 flex-1 basis-48">
                <p className="break-words font-semibold text-white">{unit}</p>
                <p className="text-sm text-white/65">{nextAttemptAt ? `Not passed. Try again from ${formatDateTime(nextAttemptAt)}.` : text}</p>
              </div>
              {score !== null ? <span className={cn('num font-display text-lg font-bold', tone)}>{score}%</span> : null}
              {open && !nextAttemptAt && canStart ? (
                <Button size="sm" variant="secondary" aria-label={`Take the ${unit} quiz`} onClick={() => onTake(unit)}>Take quiz</Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
