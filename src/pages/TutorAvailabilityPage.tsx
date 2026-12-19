import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarClock, Check, CheckCircle2, Clock, Info, Save } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import { expandAvailabilitySlot, WEEK_DAYS } from '@/utils/availability';
import type { AvailabilitySlot } from '@/types';

const TIME_SLOTS = Array.from({ length: 15 }, (_, index) => {
  const hours = String(7 + index).padStart(2, '0');
  return `${hours}:00`;
});

type WeeklySelection = Record<string, string[]>;

function emptySelection(): WeeklySelection {
  return Object.fromEntries(WEEK_DAYS.map((day) => [day, []]));
}

function endAfterLastSlot(slot: string): string {
  const [hours = '0', minutes = '0'] = slot.split(':');
  return `${String(Number(hours) + 1).padStart(2, '0')}:${minutes.padStart(2, '0')}`;
}

export function TutorAvailabilityPage() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const tutorState = useAsyncData(async () => {
    if (!user) return null;
    try { return await services.tutors.get(user.id); } catch { return null; }
  }, [user?.id]);

  const [availability, setAvailability] = useState<WeeklySelection>(emptySelection);
  const hydrated = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (tutorState.loading || hydrated.current) return;
    hydrated.current = true;
    const stored = tutorState.data?.availability ?? [];
    const next = emptySelection();
    for (const day of WEEK_DAYS) {
      const slots = stored
        .filter((slot) => slot.day === day)
        .flatMap(expandAvailabilitySlot)
        .filter((time) => TIME_SLOTS.includes(time));
      next[day] = [...new Set(slots)].sort();
    }
    setAvailability(next);
  }, [tutorState.loading, tutorState.data]);

  const selectedCount = useMemo(
    () => Object.values(availability).reduce((total, slots) => total + slots.length, 0),
    [availability],
  );

  function toggle(day: string, slot: string) {
    setSaved(false);
    setDirty(true);
    setAvailability((previous) => {
      const current = previous[day] ?? [];
      return {
        ...previous,
        [day]: current.includes(slot)
          ? current.filter((time) => time !== slot)
          : [...current, slot].sort(),
      };
    });
  }

  function setDay(day: string, slots: string[]) {
    setSaved(false);
    setDirty(true);
    setAvailability((previous) => ({ ...previous, [day]: slots }));
  }

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      const payload: AvailabilitySlot[] = WEEK_DAYS.map((day) => {
        const slots = availability[day] ?? [];
        if (slots.length === 0) return { day, enabled: false, start: '09:00', end: '17:00' };
        return { day, enabled: true, start: slots[0], end: endAfterLastSlot(slots[slots.length - 1]), slots };
      });
      await services.users.updateMe({ availability: payload });
      await refreshUser();
      setSaved(true);
      setDirty(false);
      toast.success('Availability saved', 'Students will only see these times when booking.');
    } catch (caught) {
      const appError = toAppError(caught);
      setError(appError.message);
      toast.error('Could not save your availability', appError.message);
    } finally {
      setSaving(false);
    }
  }

  const activeDays = WEEK_DAYS.filter((day) => (availability[day] ?? []).length > 0).length;
  const status = saved
    ? { label: 'Saved', icon: CheckCircle2, className: 'border-emerald-300/40 bg-emerald-400/15 text-emerald-200' }
    : dirty
      ? { label: 'Unsaved changes', icon: AlertTriangle, className: 'border-amber-300/40 bg-amber-400/15 text-amber-200' }
      : { label: 'Up to date', icon: Check, className: 'border-white/20 bg-white/10 text-white/80' };
  const StatusIcon = status.icon;

  return (
    <AppShell title="Availability">
      <div className="space-y-8">
        <section className="hero-panel p-6 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
            <div className="min-w-0">
              <p className="eyebrow">Teaching schedule</p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">My availability</h2>
              <p className="mt-2 max-w-xl text-sm text-white/75 sm:text-base">
                Select the time slots when you are available to teach. Students can only book sessions during these times.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span aria-live="polite" className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold', status.className)}>
                  <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" /> {status.label}
                </span>
                <span className="num inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white/85">
                  {selectedCount} hr{selectedCount === 1 ? '' : 's'} / week
                </span>
                <span className="num inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white/85">
                  {activeDays} of 7 days
                </span>
              </div>
            </div>

            {/* Week at a glance */}
            <div className="rounded-2xl border border-white/15 bg-night-950/35 p-4 backdrop-blur" aria-hidden="true">
              <p className="text-xs font-semibold text-white/70">Week at a glance</p>
              <div className="mt-3 flex h-24 items-end gap-2.5">
                {WEEK_DAYS.map((day) => {
                  const count = (availability[day] ?? []).length;
                  return (
                    <div key={day} className="flex w-7 flex-col items-center gap-1.5">
                      <div className="flex h-20 w-full items-end overflow-hidden rounded-md bg-white/[0.07]">
                        <div
                          className="w-full rounded-md bg-gradient-to-t from-cobalt-400 to-volt-400 transition-all duration-300"
                          style={{ height: `${(count / TIME_SLOTS.length) * 100}%` }}
                        />
                      </div>
                      <span className="text-[0.65rem] font-bold text-white/70">{day.slice(0, 2)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="weekly-schedule" className="glass overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-5 sm:px-6">
            <div className="flex items-center gap-3">
              <span className="icon-tile icon-tile-volt h-10 w-10 rounded-xl"><Clock className="h-5 w-5" aria-hidden="true" /></span>
              <div>
                <h3 id="weekly-schedule" className="font-display text-lg font-bold text-white">Weekly schedule</h3>
                <p className="text-sm text-white/55">Click a slot to toggle it on or off</p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs text-white/60" aria-hidden="true">
              <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-cobalt-500 ring-1 ring-cobalt-300/60" /> Available</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-white/15 bg-white/[0.04]" /> Off</span>
            </div>
          </div>

          {tutorState.loading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 7 }, (_, index) => (
                <div key={index} className="shimmer h-14 rounded-xl" />
              ))}
            </div>
          ) : (
            <ul>
              {WEEK_DAYS.map((day, index) => {
                const daySlots = availability[day] ?? [];
                const on = daySlots.length > 0;
                return (
                  <li
                    key={day}
                    className={cn(
                      'flex flex-col gap-3 px-5 py-4 sm:px-6 xl:flex-row xl:items-center xl:gap-5',
                      index > 0 && 'border-t border-white/[0.06]',
                      on && 'bg-[linear-gradient(90deg,rgba(21,88,201,0.08),transparent_40%)]',
                    )}
                  >
                    <div className="flex items-center justify-between gap-3 xl:w-40 xl:shrink-0 xl:flex-col xl:items-start xl:gap-0.5">
                      <div className="flex items-center gap-2.5">
                        <span className={cn('h-2 w-2 rounded-full', on ? 'bg-volt-400 shadow-[0_0_10px_rgba(212,255,36,0.8)]' : 'bg-white/20')} aria-hidden="true" />
                        <p className="font-semibold text-white">{day}</p>
                      </div>
                      <p className={cn('num text-xs', on ? 'text-cobalt-200' : 'text-white/50')}>
                        {on ? `${daySlots[0]}–${endAfterLastSlot(daySlots[daySlots.length - 1])} · ${daySlots.length} hr${daySlots.length === 1 ? '' : 's'}` : 'Unavailable'}
                      </p>
                    </div>

                    <div className="grid min-w-0 flex-1 grid-cols-5 gap-1.5 sm:grid-cols-8 xl:grid-cols-15">
                      {TIME_SLOTS.map((slot) => {
                        const active = daySlots.includes(slot);
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => toggle(day, slot)}
                            aria-label={`${active ? 'Remove' : 'Add'} ${day} ${slot}`}
                            aria-pressed={active}
                            className={cn(
                              'num h-10 rounded-lg text-xs font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-volt-400',
                              active
                                ? 'bg-gradient-to-b from-cobalt-400 to-cobalt-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_6px_16px_-8px_rgba(21,88,201,0.9)] ring-1 ring-cobalt-300/50 hover:brightness-110'
                                : 'border border-white/[0.08] bg-white/[0.03] text-white/50 hover:border-cobalt-400/60 hover:bg-cobalt-500/15 hover:text-white',
                            )}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDay(day, [...TIME_SLOTS])}
                        aria-label={`Select all ${day} slots`}
                        className="h-10 rounded-lg px-3 text-xs font-semibold text-white/65 transition hover:bg-white/5 hover:text-white"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setDay(day, [])}
                        disabled={!on}
                        aria-label={`Clear ${day}`}
                        className="h-10 rounded-lg px-3 text-xs font-semibold text-white/65 transition hover:bg-white/5 hover:text-white disabled:opacity-35 disabled:hover:bg-transparent"
                      >
                        Clear
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] bg-white/[0.02] px-5 py-5 sm:px-6">
            <p className="text-sm text-white/60">
              <span className="num font-display text-base font-bold text-white">{selectedCount}</span> {selectedCount === 1 ? 'slot' : 'slots'} selected across the week
            </p>
            <Button size="lg" leftIcon={Save} onClick={handleSave} disabled={saving || tutorState.loading}>
              {saving ? 'Saving…' : 'Save availability'}
            </Button>
          </div>
        </section>

        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        <div className={cn('glass flex items-start gap-4 p-5 sm:p-6', saved && 'border-emerald-300/30')}>
          <span className={cn('icon-tile h-10 w-10 rounded-xl', saved ? 'icon-tile-emerald' : 'icon-tile-cobalt')}>
            {saved ? <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> : <Info className="h-5 w-5" aria-hidden="true" />}
          </span>
          <div>
            <p className="font-bold text-white">{saved ? 'Saved to your tutor profile' : 'How availability works'}</p>
            <p className="mt-1 text-sm text-white/60">
              {saved
                ? 'Your selected times are live. Students cannot request sessions outside them.'
                : 'Leave a day empty to stay unavailable. Your schedule is saved to the tutor profile students browse, so keep it realistic.'
              }
            </p>
          </div>
          <CalendarClock className="ml-auto hidden h-10 w-10 shrink-0 text-white/10 sm:block" aria-hidden="true" />
        </div>
      </div>
    </AppShell>
  );
}
