import { Link } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Eye,
  GraduationCap,
  Lightbulb,
  MapPin,
  Save,
  Star,
  UserRound,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { asset } from '@/utils/asset';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import { formatRate } from '@/utils/format';
import type { AvailabilitySlot } from '@/types';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const TIME_OPTIONS = Array.from({ length: 25 }, (_, index) => {
  const hours = String(8 + Math.floor(index / 2)).padStart(2, '0');
  const minutes = index % 2 === 0 ? '00' : '30';
  return `${hours}:${minutes}`;
});

function defaultAvailability(): AvailabilitySlot[] {
  return DAYS.map((day, index) => ({ day, enabled: index < 5, start: '09:00', end: '17:00' }));
}

interface FormState {
  fullName: string; phone: string; bio: string; subjects: string;
  hourlyRate: string; location: string; yearsExperience: string;
}

export function TutorProfileEditPage() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();

  const tutorState = useAsyncData(async () => {
    if (!user) return null;
    try { return await services.tutors.get(user.id); } catch { return null; }
  }, [user?.id]);

  const [form, setForm] = useState<FormState>({
    fullName: '', phone: '', bio: '', subjects: '', hourlyRate: '', location: '', yearsExperience: '',
  });
  const [availability, setAvailability] = useState<AvailabilitySlot[]>(defaultAvailability);
  const originalAvailability = useRef<Record<string, AvailabilitySlot>>({});
  const formHydrated = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || tutorState.loading || formHydrated.current) return;
    formHydrated.current = true;
    const tutor = tutorState.data;
    setForm({
      fullName: user.fullName ?? '',
      phone: user.phone ?? '',
      bio: user.bio ?? '',
      subjects: (tutor?.listedSubjects ?? tutor?.subjects ?? []).join(', '),
      hourlyRate: tutor?.hourlyRate ? String(tutor.hourlyRate) : '',
      location: tutor?.location ?? '',
      yearsExperience: tutor?.yearsExperience != null ? String(tutor.yearsExperience) : '',
    });
    const stored = tutor?.availability ?? [];
    const mapped = DAYS.map((day): AvailabilitySlot => {
      const entries = stored.filter((s) => s.day === day);
      const enabled = entries.filter((s) => s.enabled);
      if (enabled.length === 0) return { day, enabled: false, start: '09:00', end: '17:00' };
      const starts = enabled.map((s) => s.start).sort();
      const ends = enabled.map((s) => s.end).sort();
      const slots = enabled.flatMap((s) => s.slots ?? []);
      return { day, enabled: true, start: starts[0], end: ends[ends.length - 1], slots: slots.length > 0 ? [...new Set(slots)].sort() : undefined };
    });
    originalAvailability.current = Object.fromEntries(mapped.map((s) => [s.day, s]));
    setAvailability(mapped);
  }, [user, tutorState.loading, tutorState.data]);

  const subjectsPreview = useMemo(
    () => form.subjects.split(',').map((s) => s.trim()).filter(Boolean),
    [form.subjects],
  );

  const rate = Number(form.hourlyRate);
  const preview = {
    name: form.fullName || user?.fullName || 'Your name',
    rate: Number.isFinite(rate) && rate > 0 ? rate : tutorState.data?.hourlyRate ?? null,
    rating: tutorState.data?.rating ?? null,
  };

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null); setSaved(false);
    if (!form.fullName.trim()) { setError('Enter your full name.'); return; }
    if (form.hourlyRate && (!Number.isFinite(rate) || rate < 2000)) { setError('Enter a session rate of at least UGX 2,000, or leave it blank.'); return; }
    for (const slot of availability) {
      if (slot.enabled && slot.start >= slot.end) { setError(`${slot.day}: end time must be after start time.`); return; }
    }
    const availabilityPayload = availability.map((slot): AvailabilitySlot => {
      const original = originalAvailability.current[slot.day];
      const unchanged = !!original && original.enabled === slot.enabled && original.start === slot.start && original.end === slot.end;
      return { ...slot, slots: unchanged && original?.slots ? original.slots : undefined };
    });
    setSaving(true);
    try {
      await services.users.updateMe({
        fullName: form.fullName.trim(), phone: form.phone.trim(), bio: form.bio.trim(),
        subjects: subjectsPreview, hourlyRate: form.hourlyRate ? Math.round(rate) : undefined,
        location: form.location.trim(), yearsExperience: form.yearsExperience ? Number(form.yearsExperience) : null,
        availability: availabilityPayload,
      });
      await refreshUser();
      setSaved(true);
      toast.success('Profile updated', 'Your tutor profile is now up to date.');
      window.setTimeout(() => setSaved(false), 3000);
    } catch (caught) {
      const appError = toAppError(caught);
      setError(appError.message);
      toast.error('Could not save your profile', appError.message);
    } finally { setSaving(false); }
  }

  function updateAvailability(day: string, patch: Partial<AvailabilitySlot>) {
    setAvailability((current) => current.map((slot) => (slot.day === day ? { ...slot, ...patch } : slot)));
  }

  const inputClass = 'field-dark h-12';
  const selectClass = 'field-dark h-10 w-auto cursor-pointer appearance-none py-0 pl-3 pr-8 text-sm';
  const enabledDays = availability.filter((slot) => slot.enabled).length;

  return (
    <AppShell title="My profile">
      <div className="space-y-8">
        <section className="hero-panel p-6 sm:p-8">
          <div className="flex min-w-0 items-start gap-4">
            <span className="hidden h-14 w-14 shrink-0 place-items-center rounded-2xl border border-white/20 bg-white/10 text-volt-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] sm:grid">
              <UserRound className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="eyebrow">Tutor account</p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">My tutor profile</h2>
              <p className="mt-2 text-sm text-white/75 sm:text-base">Students see this information when deciding who to book.</p>
            </div>
          </div>
        </section>

        {tutorState.loading ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="shimmer h-96 rounded-[1.25rem]" />
            <div className="shimmer h-[32rem] rounded-[1.25rem] lg:col-span-2" />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Live preview */}
            <aside className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:self-start">
              <div className="glass-strong ring-gradient overflow-hidden">
                <div className="relative h-28">
                  <img src={asset('/img/library-study.jpg')} alt="" className="h-full w-full object-cover opacity-60" />
                  <div className="absolute inset-0 bg-gradient-to-b from-cobalt-700/40 to-[#0d1526]" />
                  <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-night-950/50 px-2.5 py-1 text-[0.7rem] font-bold uppercase tracking-wider text-white/85 backdrop-blur">
                    <Eye className="h-3 w-3" aria-hidden="true" /> Live preview
                  </span>
                </div>
                <div className="relative -mt-12 px-6 pb-6 text-center">
                  <Avatar name={preview.name} src={user?.avatarUrl} size="xl" className="mx-auto ring-4 ring-[#0d1526]" />
                  <h3 className="mt-3 break-words font-display text-xl font-bold text-white">{preview.name}</h3>
                  <p className="mt-0.5 truncate text-sm text-white/55">{user?.email}</p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <Badge tone="brand" icon={<BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />}>Tutor</Badge>
                    {preview.rating ? (
                      <Badge tone="accent" icon={<Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}>{preview.rating.toFixed(1)}</Badge>
                    ) : null}
                  </div>
                  {form.location.trim() ? (
                    <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-white/60">
                      <MapPin className="h-3.5 w-3.5 text-cobalt-300" aria-hidden="true" /> {form.location.trim()}
                    </p>
                  ) : null}
                  {subjectsPreview.length > 0 ? (
                    <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                      {subjectsPreview.slice(0, 6).map((subject) => <span key={subject} className="tag">{subject}</span>)}
                    </div>
                  ) : null}
                  <div className="divider-glow my-5" />
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/55">Session rate</p>
                  <p className="num mt-1 font-display text-3xl font-extrabold tracking-tight text-white">
                    {preview.rate ? formatRate(preview.rate) : <span className="text-base font-normal text-white/50">Rate not set</span>}
                  </p>
                </div>
              </div>

              <div className="glass p-5">
                <p className="flex items-center gap-2 text-sm font-bold text-volt-400">
                  <Lightbulb className="h-4 w-4" aria-hidden="true" /> Profile tips
                </p>
                <ul className="mt-3 space-y-2 text-sm text-white/65">
                  {['List the exact course units you teach.', 'Keep your bio short and student-friendly.', 'Set realistic times you can actually attend.'].map((tip) => (
                    <li key={tip} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>
            </aside>

            {/* Form */}
            <form onSubmit={handleSubmit} className="min-w-0 space-y-6 lg:col-span-2">
              <section aria-labelledby="profile-details" className="glass overflow-hidden">
                <div className="flex items-center gap-3 border-b border-white/[0.07] px-5 py-5 sm:px-6">
                  <span className="icon-tile icon-tile-cobalt h-10 w-10 rounded-xl"><UserRound className="h-5 w-5" aria-hidden="true" /></span>
                  <div>
                    <h3 id="profile-details" className="font-display text-lg font-bold text-white">Profile details</h3>
                    <p className="text-sm text-white/55">Your public tutor information</p>
                  </div>
                </div>
                <div className="space-y-5 p-5 sm:p-6">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="tp-name" className="mb-1.5 block text-sm font-semibold text-white/85">Full name *</label>
                      <input id="tp-name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={inputClass} required />
                    </div>
                    <div>
                      <label htmlFor="tp-phone" className="mb-1.5 block text-sm font-semibold text-white/85">Phone number</label>
                      <input id="tp-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+256 7XX XXX XXX" className={inputClass} />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="tp-bio" className="block text-sm font-semibold text-white/85">Short bio</label>
                      <span className="num text-xs text-white/50">{form.bio.length} chars</span>
                    </div>
                    <textarea id="tp-bio" rows={4} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="Tell students what you study, what you teach and how you help." className="field-dark resize-y leading-relaxed" />
                  </div>
                </div>
              </section>

              <section aria-labelledby="profile-teaching" className="glass overflow-hidden">
                <div className="flex items-center gap-3 border-b border-white/[0.07] px-5 py-5 sm:px-6">
                  <span className="icon-tile icon-tile-volt h-10 w-10 rounded-xl"><GraduationCap className="h-5 w-5" aria-hidden="true" /></span>
                  <div>
                    <h3 id="profile-teaching" className="font-display text-lg font-bold text-white">Teaching &amp; pricing</h3>
                    <p className="text-sm text-white/55">What you teach, where, and for how much</p>
                  </div>
                </div>
                <div className="space-y-5 p-5 sm:p-6">
                  <div>
                    <label htmlFor="tp-subjects" className="mb-1.5 block text-sm font-semibold text-white/85">Course units you teach</label>
                    <input id="tp-subjects" value={form.subjects} onChange={(e) => setForm({ ...form, subjects: e.target.value })} placeholder="e.g. Calculus, Database Systems, Statistics" className={inputClass} />
                    <p className="mt-1.5 text-xs text-white/50">
                      Separate each unit with a comma. Students only see units you are verified in.{' '}
                      <Link to="/tutor/assessment" className="font-semibold text-volt-400 hover:underline">Get verified in a unit</Link>
                    </p>
                    {subjectsPreview.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {subjectsPreview.map((subject) => (
                          <span key={subject} className="tag gap-1 px-2.5 py-1">
                            <BookOpen className="h-3 w-3" aria-hidden="true" /> {subject}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid gap-5 sm:grid-cols-3">
                    <div>
                      <label htmlFor="tp-rate" className="mb-1.5 block text-sm font-semibold text-white/85">Rate per session (UGX)</label>
                      <input id="tp-rate" inputMode="numeric" value={form.hourlyRate} onChange={(e) => setForm({ ...form, hourlyRate: e.target.value.replace(/[^\d]/g, '') })} placeholder="15000" className={`${inputClass} num font-semibold`} />
                    </div>
                    <div>
                      <label htmlFor="tp-location" className="mb-1.5 block text-sm font-semibold text-white/85">Campus / location</label>
                      <input id="tp-location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Makerere University" className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor="tp-years" className="mb-1.5 block text-sm font-semibold text-white/85">Years of study</label>
                      <input id="tp-years" inputMode="numeric" value={form.yearsExperience} onChange={(e) => setForm({ ...form, yearsExperience: e.target.value.replace(/[^\d]/g, '') })} placeholder="2" className={inputClass} />
                    </div>
                  </div>
                </div>
              </section>

              {/* Weekly availability */}
              <section aria-labelledby="profile-availability" className="glass overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-5 sm:px-6">
                  <div className="flex items-center gap-3">
                    <span className="icon-tile icon-tile-violet h-10 w-10 rounded-xl"><CalendarClock className="h-5 w-5" aria-hidden="true" /></span>
                    <div>
                      <h3 id="profile-availability" className="font-display text-lg font-bold text-white">Weekly availability</h3>
                      <p className="text-sm text-white/55">Students can only request sessions inside these windows.</p>
                    </div>
                  </div>
                  <span className="num rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-white/70">{enabledDays} of 7 days on</span>
                </div>
                <ul>
                  {availability.map((slot, idx) => (
                    <li key={slot.day} className={`flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:px-6 ${idx > 0 ? 'border-t border-white/[0.06]' : ''}`}>
                      <div className="flex flex-1 items-center gap-3">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={slot.enabled}
                          aria-label={`${slot.day} available`}
                          onClick={() => updateAvailability(slot.day, { enabled: !slot.enabled })}
                          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400 ${slot.enabled ? 'bg-cobalt-500 shadow-[0_0_14px_-2px_rgba(21,88,201,0.9)]' : 'bg-white/15'}`}
                        >
                          <span className={`absolute top-0.5 h-5 w-5 rounded-full shadow transition-all duration-200 ${slot.enabled ? 'left-[1.375rem] bg-volt-400' : 'left-0.5 bg-white/70'}`} />
                        </button>
                        <span className={`font-semibold ${slot.enabled ? 'text-white' : 'text-white/55'}`}>{slot.day}</span>
                      </div>
                      {slot.enabled ? (
                        <div className="flex items-center gap-2 pl-14 sm:pl-0">
                          <div className="relative">
                            <select
                              aria-label={`${slot.day} start time`}
                              value={slot.start}
                              onChange={(e) => updateAvailability(slot.day, { start: e.target.value })}
                              className={selectClass}
                              style={{ colorScheme: 'dark' }}
                            >
                              {TIME_OPTIONS.slice(0, -1).map((time) => <option key={time} value={time} style={{ background: '#0d1526' }}>{time}</option>)}
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cobalt-300" aria-hidden="true" />
                          </div>
                          <span className="text-sm text-white/50">to</span>
                          <div className="relative">
                            <select
                              aria-label={`${slot.day} end time`}
                              value={slot.end}
                              onChange={(e) => updateAvailability(slot.day, { end: e.target.value })}
                              className={selectClass}
                              style={{ colorScheme: 'dark' }}
                            >
                              {TIME_OPTIONS.slice(1).map((time) => <option key={time} value={time} style={{ background: '#0d1526' }}>{time}</option>)}
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cobalt-300" aria-hidden="true" />
                          </div>
                        </div>
                      ) : (
                        <span className="pl-14 text-sm text-white/50 sm:pl-0">Unavailable</span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>

              {error && (
                <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {error}
                </div>
              )}

              <div className="glass-strong sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                {saved ? (
                  <p className="flex items-center gap-2 text-sm font-semibold text-volt-400">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Changes saved
                  </p>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-white/65">
                    <MapPin className="h-4 w-4 text-cobalt-300" aria-hidden="true" />
                    All changes are visible to students immediately.
                  </p>
                )}
                <Button type="submit" size="lg" leftIcon={Save} disabled={saving}>
                  {saving ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
