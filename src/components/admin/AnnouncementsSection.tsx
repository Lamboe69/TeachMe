import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle2,
  CircleStop,
  Eye,
  GraduationCap,
  Info,
  Megaphone,
  Radio,
  Send,
  Trash2,
  TriangleAlert,
  Users,
  UserRound,
} from 'lucide-react';
import { AnnouncementCard } from '@/components/layout/AnnouncementBanner';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import type { Announcement, AnnouncementAudience, AnnouncementTone } from '@/types';
import { absoluteTime, relativeTime } from './analytics';
import {
  AdminButton,
  AdminCard,
  AdminError,
  AdminModal,
  AdminSkeleton,
  EmptyState,
  FilterChips,
  Pill,
  SegmentedControl,
  useAdminToast,
} from './ui';

const AUDIENCE_LABEL: Record<AnnouncementAudience, string> = {
  ALL: 'Everyone',
  STUDENTS: 'Students',
  TUTORS: 'Tutors',
};

type Status = 'live' | 'ending' | 'ended';

/** The API returns `active` as stored, so an expired announcement may still say active: derive it here. */
function statusOf(a: Announcement, now = Date.now()): Status {
  if (!a.active) return 'ended';
  if (a.expiresAt) {
    const end = new Date(a.expiresAt).getTime();
    if (!Number.isNaN(end) && end <= now) return 'ended';
    return 'ending';
  }
  return 'live';
}

const shortDate = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Kampala' });

/** Today's date as YYYY-MM-DD in Kampala, for the date input's min. */
function todayKampala(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala' }).format(new Date());
}

export function AnnouncementsSection() {
  const [params, setParams] = useSearchParams();
  const { toast } = useAdminToast();
  const list = useAsyncData(() => services.admin.listAnnouncements(), []);
  const titleRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<AnnouncementAudience>('ALL');
  const [tone, setTone] = useState<AnnouncementTone>('INFO');
  const [expiry, setExpiry] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'ended'>('all');
  const [confirm, setConfirm] = useState<{ kind: 'end' | 'delete'; item: Announcement } | null>(null);
  const [acting, setActing] = useState(false);
  // Fixed per data load, so status labels don't flicker between renders.
  const [now, setNow] = useState(() => Date.now());

  // ?compose=1 (from the command palette / overview) jumps to the composer.
  const compose = params.get('compose');
  useEffect(() => {
    if (compose !== '1') return;
    titleRef.current?.focus();
    titleRef.current?.scrollIntoView({ block: 'center' });
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('compose');
        return next;
      },
      { replace: true },
    );
  }, [compose, setParams]);

  const items = useMemo(() => list.data ?? [], [list.data]);
  const counts = useMemo(() => {
    const active = items.filter((a) => statusOf(a, now) !== 'ended').length;
    return { all: items.length, active, ended: items.length - active };
  }, [items, now]);
  const visible = useMemo(() => {
    return items.filter((a) => {
      const st = statusOf(a, now);
      if (filter === 'active') return st !== 'ended';
      if (filter === 'ended') return st === 'ended';
      return true;
    });
  }, [items, filter, now]);

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const t = title.trim();
    const b = body.trim();
    if (t.length < 3 || t.length > 120) return setFormError('The title needs 3 to 120 characters.');
    if (b.length < 3 || b.length > 1000) return setFormError('The message needs 3 to 1,000 characters.');
    let expiresAt: string | null = null;
    if (expiry) {
      // End of the chosen day, Kampala time (UTC+3, no daylight saving).
      const end = new Date(`${expiry}T23:59:59+03:00`);
      if (Number.isNaN(end.getTime()) || end.getTime() <= Date.now()) return setFormError('Pick an end date from today onwards.');
      expiresAt = end.toISOString();
    }
    setPublishing(true);
    try {
      await services.admin.createAnnouncement({ title: t, body: b, audience, tone, expiresAt });
      toast(`Announcement published to ${AUDIENCE_LABEL[audience].toLowerCase()}.`);
      setTitle('');
      setBody('');
      setExpiry('');
      setNow(Date.now());
      list.reload();
    } catch (err) {
      setFormError(toAppError(err).message);
    } finally {
      setPublishing(false);
    }
  };

  const runConfirm = async () => {
    if (!confirm) return;
    setActing(true);
    try {
      if (confirm.kind === 'end') {
        await services.admin.endAnnouncement(confirm.item.id);
        toast('Announcement ended. Users no longer see it.');
      } else {
        await services.admin.deleteAnnouncement(confirm.item.id);
        toast('Announcement deleted.');
      }
      setConfirm(null);
      setNow(Date.now());
      list.reload();
    } catch (err) {
      toast(toAppError(err).message, 'error');
    } finally {
      setActing(false);
    }
  };

  return (
    <div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <AdminCard title="New announcement" description="Users can dismiss it; it stays dismissed on their device.">
          <form onSubmit={publish} className="space-y-5">
            <label className="block">
              <span className="admin-label">Title</span>
              <input
                ref={titleRef}
                className="admin-input"
                value={title}
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Exam season: book early"
              />
              <span className="mt-1 block text-right text-[11px] text-slate-400 tabular-nums">{title.length}/120</span>
            </label>
            <label className="block">
              <span className="admin-label">Message</span>
              <textarea
                className="admin-input min-h-[110px] resize-y"
                value={body}
                maxLength={1000}
                onChange={(e) => setBody(e.target.value)}
                placeholder="What should users know?"
              />
              <span className="mt-1 block text-right text-[11px] text-slate-400 tabular-nums">{body.length}/1000</span>
            </label>
            <div className="grid gap-4">
              <div>
                <span className="admin-label">Audience</span>
                <SegmentedControl
                  label="Audience"
                  className="w-full"
                  value={audience}
                  onChange={setAudience}
                  options={[
                    { value: 'ALL', label: 'Everyone', icon: Users },
                    { value: 'STUDENTS', label: 'Students', icon: GraduationCap },
                    { value: 'TUTORS', label: 'Tutors', icon: UserRound },
                  ]}
                />
              </div>
              <div>
                <span className="admin-label">Tone</span>
                <SegmentedControl
                  label="Tone"
                  className="w-full"
                  value={tone}
                  onChange={setTone}
                  options={[
                    { value: 'INFO', label: 'Info', icon: Info },
                    { value: 'SUCCESS', label: 'Success', icon: CheckCircle2 },
                    { value: 'WARNING', label: 'Warning', icon: TriangleAlert },
                  ]}
                />
              </div>
            </div>
            <label className="block sm:max-w-xs">
              <span className="admin-label">
                End date <span className="font-normal text-slate-400">(optional)</span>
              </span>
              <input type="date" className="admin-input" value={expiry} min={todayKampala()} onChange={(e) => setExpiry(e.target.value)} />
              <span className="mt-1 block text-xs text-slate-500">
                {expiry ? 'Stops showing at the end of that day (Kampala time).' : 'Without a date it runs until you end it.'}
              </span>
            </label>
            {formError ? (
              <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-100">
                {formError}
              </p>
            ) : null}
            <div className="flex justify-end">
              <AdminButton type="submit" variant="primary" icon={Send} loading={publishing}>
                Publish announcement
              </AdminButton>
            </div>
          </form>
        </AdminCard>

        <AdminCard
          title={
            <span className="inline-flex items-center gap-2">
              <Eye className="h-4 w-4 text-slate-400" aria-hidden="true" /> Live preview
            </span>
          }
          description={`Exactly as ${AUDIENCE_LABEL[audience].toLowerCase()} will see it at the top of their pages.`}
        >
          <div
            className="relative overflow-hidden rounded-2xl p-4 sm:p-6"
            style={{ background: 'radial-gradient(120% 80% at 0% 0%, rgba(21,88,201,0.35) 0%, transparent 60%), linear-gradient(180deg, #0a1124 0%, #05070d 100%)' }}
          >
            <div className="mb-4 flex items-center justify-between border-b border-white/[0.06] pb-3">
              <span className="text-sm font-bold text-white">{audience === 'TUTORS' ? 'Tutor dashboard' : 'Dashboard'}</span>
              <span className="h-7 w-7 rounded-full bg-gradient-to-br from-cobalt-400 to-violet-500" aria-hidden="true" />
            </div>
            <AnnouncementCard title={title.trim()} body={body.trim()} tone={tone} />
            <div className="mt-4 grid grid-cols-3 gap-3" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 rounded-xl border border-white/[0.06] bg-white/[0.03]" />
              ))}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500">
            <Pill icon={Users}>{AUDIENCE_LABEL[audience]}</Pill>
            <Pill icon={CalendarClock}>{expiry ? `Ends ${shortDate(`${expiry}T12:00:00+03:00`)}` : 'No end date'}</Pill>
          </div>
        </AdminCard>
      </div>

      <AdminCard
        className="mt-6"
        title="Published announcements"
        description="Newest first"
        actions={
          <FilterChips
            label="Filter announcements"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'active', label: 'Live', count: counts.active },
              { value: 'ended', label: 'Ended', count: counts.ended },
            ]}
          />
        }
        bodyClassName="p-0"
      >
        {list.error && !list.data ? (
          <div className="p-5">
            <AdminError error={list.error} onRetry={list.reload} title="Could not load announcements" />
          </div>
        ) : list.loading && !list.data ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => (
              <AdminSkeleton key={i} className="h-20" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState icon={Megaphone} title={items.length === 0 ? 'No announcements yet' : 'Nothing here'}>
            {items.length === 0 ? 'Your first announcement will be listed here.' : 'No announcements match this filter.'}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((a) => {
              const st = statusOf(a, now);
              return (
                <li key={a.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {st === 'live' ? (
                        <Pill tone="emerald" icon={Radio}>
                          Live
                        </Pill>
                      ) : st === 'ending' ? (
                        <Pill tone="blue" icon={CalendarClock}>
                          Live · ends {shortDate(a.expiresAt!)}
                        </Pill>
                      ) : (
                        <Pill tone="slate" icon={CircleStop}>
                          Ended
                        </Pill>
                      )}
                      <Pill tone={a.tone === 'WARNING' ? 'amber' : a.tone === 'SUCCESS' ? 'emerald' : 'violet'}>
                        {a.tone === 'WARNING' ? 'Warning' : a.tone === 'SUCCESS' ? 'Success' : 'Info'}
                      </Pill>
                      <Pill icon={Users}>{AUDIENCE_LABEL[a.audience]}</Pill>
                    </div>
                    <p className="mt-2 font-semibold text-slate-900">{a.title}</p>
                    <p className="mt-0.5 whitespace-pre-line text-sm text-slate-600">{a.body}</p>
                    <p className="mt-2 text-xs text-slate-400">
                      {a.createdByName ? `${a.createdByName} · ` : ''}
                      <time dateTime={a.createdAt ?? undefined} title={absoluteTime(a.createdAt)}>
                        {relativeTime(a.createdAt)}
                      </time>
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {st !== 'ended' ? (
                      <AdminButton size="sm" icon={CircleStop} onClick={() => setConfirm({ kind: 'end', item: a })}>
                        End
                      </AdminButton>
                    ) : null}
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      icon={Trash2}
                      onClick={() => setConfirm({ kind: 'delete', item: a })}
                      className="text-rose-600 hover:bg-rose-50"
                    >
                      Delete
                    </AdminButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </AdminCard>

      <AdminModal
        open={confirm !== null}
        onClose={() => (acting ? undefined : setConfirm(null))}
        icon={confirm?.kind === 'delete' ? Trash2 : CircleStop}
        tone={confirm?.kind === 'delete' ? 'rose' : 'amber'}
        title={confirm?.kind === 'delete' ? 'Delete this announcement?' : 'End this announcement?'}
        description={
          confirm?.kind === 'delete'
            ? 'It disappears for users and is removed from this list. The audit log keeps a record.'
            : 'Users stop seeing it straight away. It stays in this list as ended.'
        }
        footer={
          <>
            <AdminButton onClick={() => setConfirm(null)} disabled={acting}>
              Cancel
            </AdminButton>
            <AdminButton variant={confirm?.kind === 'delete' ? 'danger' : 'primary'} loading={acting} onClick={() => void runConfirm()}>
              {confirm?.kind === 'delete' ? 'Delete' : 'End announcement'}
            </AdminButton>
          </>
        }
      >
        {confirm ? (
          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
            <p className="text-sm font-semibold text-slate-900">{confirm.item.title}</p>
            <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{confirm.item.body}</p>
          </div>
        ) : null}
      </AdminModal>
    </div>
  );
}
