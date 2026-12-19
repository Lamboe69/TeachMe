import { BadgeCheck } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';

/** Shown on the tutor dashboard while any of the tutor's units is hidden from students. */
export function AssessmentPrompt() {
  const { data } = useAsyncData(() => services.assessments.getOverview(), []);
  if (!data) return null;
  const untested = data.units.filter((u) => u.status === 'NOT_PASSED' || u.status === 'REJECTED');
  const passed = data.units.some((u) => u.status === 'WAITING' || u.status === 'VERIFIED');
  if (data.verified && !untested.length) return null;

  const names = untested.map((u) => u.unit).join(', ');
  const copy = data.verified
    ? {
        title: `Students cannot book you for ${untested.length === 1 ? names : `${untested.length} of your units`}`,
        text: untested.length === 1 ? 'Pass its quiz to get verified in it too.' : `Pass a quiz in each one: ${names}.`,
        to: '/tutor/assessment',
        action: 'Get verified',
      }
    : passed
      ? {
          title: 'Almost there: an admin will review your quiz',
          text: 'Complete your bio, rate and availability so they can approve you.',
          to: '/tutor/profile/edit',
          action: 'Check my profile',
        }
      : {
          title: 'Students cannot find you yet',
          text: `Upload the lecture notes for a unit you understand and pass a ${data.minutes}-minute quiz on them. Any year of study can tutor.`,
          to: '/tutor/assessment',
          action: data.current ? 'Continue' : 'Get verified',
        };
  return (
    <section className="glass ring-gradient flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <span className="icon-tile icon-tile-volt h-12 w-12 shrink-0"><BadgeCheck className="h-6 w-6" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <h3 className="font-display text-lg font-bold text-white">{copy.title}</h3>
        <p className="text-sm text-white/70">{copy.text}</p>
      </div>
      <ButtonLink to={copy.to} className="shrink-0">{copy.action}</ButtonLink>
    </section>
  );
}
