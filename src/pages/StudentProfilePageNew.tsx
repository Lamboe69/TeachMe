import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen, CalendarDays, CheckCircle2, ChevronRight, EyeOff, FileText, GraduationCap, KeyRound, Lock, LogOut,
  Mail, PencilLine, Phone, Save, ShieldCheck, User, UserPen, Users,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import { formatDate } from '@/utils/format';
import type { Session } from '@/types';

const BIO_LIMIT = 280;

export function StudentProfilePageNew() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    fullName: user?.fullName ?? '',
    phone: user?.phone ?? '',
    bio: user?.bio ?? '',
  });

  const sessionsState = useAsyncData(() => services.sessions.listMine(), []);
  const sessions = useMemo<Session[]>(() => sessionsState.data ?? [], [sessionsState.data]);
  const stats = useMemo(() => {
    const completed = sessions.filter((s) => s.status === 'COMPLETED').length;
    const tutors = new Set(sessions.map((s) => s.tutor?.id).filter(Boolean)).size;
    return { total: sessions.length, completed, tutors };
  }, [sessions]);

  const dirty =
    formData.fullName !== (user?.fullName ?? '') ||
    formData.phone !== (user?.phone ?? '') ||
    formData.bio !== (user?.bio ?? '');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty || saving) return;
    setSaving(true);
    try {
      const updated = await services.users.updateMe({
        fullName: formData.fullName.trim(),
        phone: formData.phone.trim() || undefined,
        bio: formData.bio.trim() || undefined,
      });
      setUser(updated);
      setFormData({
        fullName: updated.fullName ?? '',
        phone: updated.phone ?? '',
        bio: updated.bio ?? '',
      });
      toast.success('Profile updated', 'Your details have been saved.');
    } catch (error) {
      toast.error('Could not save', toAppError(error).message);
    } finally {
      setSaving(false);
    }
  };

  const statItems = [
    { label: 'Sessions', value: stats.total, icon: BookOpen, tint: 'icon-tile-cobalt' },
    { label: 'Completed', value: stats.completed, icon: CheckCircle2, tint: 'icon-tile-emerald' },
    { label: 'Tutors', value: stats.tutors, icon: Users, tint: 'icon-tile-violet' },
  ];

  return (
    <AppShell title="Profile">
      <div className="space-y-6">
        {/* ── Profile header ───────────────────────────────────── */}
        <section className="hero-panel p-6 sm:p-8" aria-labelledby="profile-heading">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
              <div className="relative shrink-0">
                <Avatar name={user?.fullName ?? '?'} src={user?.avatarUrl} size="xl" className="ring-4" />
                <span className="absolute bottom-1 right-1 h-5 w-5 rounded-full border-4 border-cobalt-700 bg-emerald-400" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="eyebrow justify-center sm:justify-start">Account</p>
                <h2 id="profile-heading" className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">My profile</h2>
                <p className="mt-1 break-words text-lg font-semibold text-white/90">{user?.fullName}</p>
                <p className="mt-1 text-sm text-white/70">Keep your contact details up to date so tutors can reach you</p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-volt-400 px-3 py-1 text-xs font-bold text-night-950">
                    <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" /> Student
                  </span>
                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-white/80">
                    <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{user?.email}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-white/80">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> Member since {formatDate(user?.createdAt)}
                  </span>
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-3 gap-2 sm:gap-3 lg:w-[26rem]">
              {statItems.map((stat) => (
                <div key={stat.label} className="min-w-0 rounded-2xl border border-white/15 bg-night-950/35 p-3 text-center backdrop-blur sm:p-4">
                  <span className={`icon-tile ${stat.tint} mx-auto h-9 w-9 rounded-xl`}>
                    <stat.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <dd className="num mt-2 font-display text-2xl font-extrabold text-white">
                    {sessionsState.loading ? '—' : stat.value}
                  </dd>
                  <dt className="text-xs text-white/65">{stat.label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* ── Form ───────────────────────────────────────────── */}
          <div className="min-w-0 lg:col-span-2">
            <form onSubmit={handleSave} className="glass overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-6 py-5">
                <div className="flex items-center gap-3">
                  <span className="icon-tile icon-tile-cobalt h-10 w-10 rounded-xl">
                    <UserPen className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">Edit your details</h3>
                    <p className="text-sm text-white/55">Update your personal information</p>
                  </div>
                </div>
                {dirty && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-200">
                    <PencilLine className="h-3.5 w-3.5" aria-hidden="true" /> Unsaved changes
                  </span>
                )}
              </div>

              <div className="p-6">
                <p className="eyebrow mb-4">Contact</p>
                <div className="grid gap-5 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <label htmlFor="profile-name" className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-white/85">
                      <User className="h-4 w-4 text-cobalt-300" aria-hidden="true" /> Full name *
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      className="field-dark h-12"
                      required
                    />
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="profile-email" className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-white/85">
                      <Mail className="h-4 w-4 text-cobalt-300" aria-hidden="true" /> Email address
                    </label>
                    <div className="relative">
                      <input
                        id="profile-email"
                        type="email"
                        value={user?.email ?? ''}
                        disabled
                        className="field-dark h-12 cursor-not-allowed pr-10 text-white/55"
                      />
                      <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" aria-hidden="true" />
                    </div>
                    <p className="mt-1.5 text-xs text-white/50">Your email address cannot be changed</p>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="profile-phone" className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-white/85">
                      <Phone className="h-4 w-4 text-cobalt-300" aria-hidden="true" /> Phone number (optional)
                    </label>
                    <input
                      id="profile-phone"
                      type="tel"
                      placeholder="+256 7XX XXX XXX"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="field-dark h-12"
                    />
                  </div>
                </div>
              </div>

              <div className="divider-glow mx-6" />

              <div className="p-6">
                <p className="eyebrow mb-4">About you</p>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="profile-bio" className="flex items-center gap-2 text-sm font-semibold text-white/85">
                    <FileText className="h-4 w-4 text-cobalt-300" aria-hidden="true" /> Short bio (optional)
                  </label>
                  <span className={`num text-xs ${formData.bio.length > BIO_LIMIT ? 'text-rose-300' : 'text-white/50'}`}>
                    {formData.bio.length}/{BIO_LIMIT}
                  </span>
                </div>
                <textarea
                  id="profile-bio"
                  placeholder="Tell tutors which subjects and course units you're studying"
                  rows={4}
                  maxLength={BIO_LIMIT}
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  className="field-dark resize-y"
                />
              </div>

              <div className="flex flex-col gap-3 border-t border-white/[0.07] bg-white/[0.02] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-2 text-xs text-white/55">
                  {dirty ? (
                    <PencilLine className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  )}
                  {dirty ? 'You have unsaved changes.' : 'All changes saved.'}
                </p>
                <button
                  type="submit"
                  disabled={saving || !dirty}
                  className="btn-sheen inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 px-7 text-sm font-bold text-night-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_10px_28px_-12px_rgba(212,255,36,0.75)] transition hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>

          {/* ── Right rail ─────────────────────────────────────── */}
          <aside className="min-w-0 space-y-5">
            <section className="glass p-5">
              <div className="flex items-start gap-3">
                <span className="icon-tile icon-tile-volt h-10 w-10 rounded-xl">
                  <EyeOff className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">Privacy note</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-white/60">
                    Tutors see your name and booking message. Your email is never shown to other learners.
                  </p>
                </div>
              </div>
            </section>

            <section className="glass p-5" aria-labelledby="security-heading">
              <div className="mb-4 flex items-center gap-3">
                <span className="icon-tile icon-tile-emerald h-10 w-10 rounded-xl">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <p id="security-heading" className="text-sm font-bold text-white">Security</p>
              </div>
              <div className="space-y-2">
                <Link
                  to="/forgot-password"
                  className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm font-semibold text-white transition hover:border-cobalt-400/60 hover:bg-cobalt-500/15"
                >
                  <span className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-cobalt-300" aria-hidden="true" /> Change password
                  </span>
                  <ChevronRight className="h-4 w-4 text-white/40" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-rose-300/25 bg-rose-400/[0.06] px-4 text-sm font-semibold text-rose-200 transition hover:bg-rose-400/15"
                >
                  <span className="flex items-center gap-2">
                    <LogOut className="h-4 w-4" aria-hidden="true" /> Log out
                  </span>
                  <ChevronRight className="h-4 w-4 text-rose-200/50" aria-hidden="true" />
                </button>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
