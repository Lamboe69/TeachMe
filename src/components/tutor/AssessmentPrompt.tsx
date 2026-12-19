import { BadgeCheck } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { formatDateTime } from '@/utils/format';

/** Shown on the tutor dashboard until students can find this tutor. */
export function AssessmentPrompt() {
  const { data } = useAsyncData(() => services.assessments.getOverview(), []);
  if (!data || data.verified) return null;
  const passed = data.units.length > 0;
  const retry = !passed && data.nextAttemptAt;
  return (
    <section className="glass ring-gradient flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <span className="icon-tile icon-tile-volt h-12 w-12 shrink-0"><BadgeCheck className="h-6 w-6" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <h3 className="font-display text-lg font-bold text-white">
          {passed ? 'Almost there: an admin will review your quiz' : 'Students cannot find you yet'}
        </h3>
        <p className="text-sm text-white/70">
          {passed
            ? 'Complete your bio, rate and availability so they can approve you.'
            : retry
              ? `Your next assessment attempt opens on ${formatDateTime(retry)}.`
              : `Upload the lecture notes for a unit you understand and pass a ${data.minutes}-minute quiz on them. Any year of study can tutor.`}
        </p>
      </div>
      <ButtonLink to={passed ? '/tutor/profile/edit' : '/tutor/assessment'} className="shrink-0">
        {passed ? 'Check my profile' : retry ? 'See feedback' : data.current ? 'Continue' : 'Get verified'}
      </ButtonLink>
    </section>
  );
}
