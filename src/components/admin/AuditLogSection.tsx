import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  CalendarX,
  CircleStop,
  Download,
  Eye,
  EyeOff,
  Landmark,
  Megaphone,
  MessageSquareWarning,
  ScrollText,
  Search,
  Settings2,
  Sparkles,
  StarOff,
  Trash2,
  UserCheck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { downloadCsv, toCsv } from '@/utils/csv';
import { cn } from '@/utils/cn';
import type { AuditEntry } from '@/services/admin.types';
import { absoluteTime, relativeTime } from './analytics';
import { AdminButton, AdminCard, AdminError, AdminSkeleton, EmptyState, FilterChips, type IconTone } from './ui';

const ACTIONS: Record<string, { label: string; icon: LucideIcon; tone: IconTone; group: Group }> = {
  USER_SUSPENDED: { label: 'Suspended user', icon: Ban, tone: 'rose', group: 'users' },
  USER_REACTIVATED: { label: 'Reactivated user', icon: UserCheck, tone: 'emerald', group: 'users' },
  WALLET_ADJUSTED: { label: 'Adjusted wallet', icon: Wallet, tone: 'amber', group: 'users' },
  TUTOR_VERIFIED: { label: 'Verified tutor', icon: BadgeCheck, tone: 'blue', group: 'tutors' },
  TUTOR_UNVERIFIED: { label: 'Removed verification', icon: BadgeCheck, tone: 'slate', group: 'tutors' },
  TUTOR_UNIT_APPROVED: { label: 'Approved course unit', icon: BadgeCheck, tone: 'blue', group: 'tutors' },
  TUTOR_UNIT_REJECTED: { label: 'Rejected course unit', icon: BadgeCheck, tone: 'rose', group: 'tutors' },
  TUTOR_CHANGES_REQUESTED: { label: 'Requested changes from tutor', icon: MessageSquareWarning, tone: 'amber', group: 'tutors' },
  TUTOR_FEATURED: { label: 'Featured tutor', icon: Sparkles, tone: 'violet', group: 'tutors' },
  TUTOR_UNFEATURED: { label: 'Unfeatured tutor', icon: StarOff, tone: 'slate', group: 'tutors' },
  SESSION_CANCELLED: { label: 'Cancelled session', icon: CalendarX, tone: 'rose', group: 'sessions' },
  DISPUTE_RESOLVED: { label: 'Resolved dispute', icon: AlertTriangle, tone: 'amber', group: 'sessions' },
  REVIEW_HIDDEN: { label: 'Hid review', icon: EyeOff, tone: 'rose', group: 'reviews' },
  REVIEW_RESTORED: { label: 'Restored review', icon: Eye, tone: 'emerald', group: 'reviews' },
  ANNOUNCEMENT_PUBLISHED: { label: 'Published announcement', icon: Megaphone, tone: 'violet', group: 'platform' },
  ANNOUNCEMENT_ENDED: { label: 'Ended announcement', icon: CircleStop, tone: 'slate', group: 'platform' },
  ANNOUNCEMENT_DELETED: { label: 'Deleted announcement', icon: Trash2, tone: 'rose', group: 'platform' },
  SETTINGS_UPDATED: { label: 'Updated settings', icon: Settings2, tone: 'blue', group: 'platform' },
  PLATFORM_WITHDRAWAL: { label: 'Withdrew platform funds', icon: Landmark, tone: 'emerald', group: 'platform' },
};

type Group = 'all' | 'users' | 'tutors' | 'sessions' | 'reviews' | 'platform';

const GROUP_LABEL: Record<Group, string> = {
  all: 'All',
  users: 'Users & wallets',
  tutors: 'Tutor vetting',
  sessions: 'Sessions',
  reviews: 'Reviews',
  platform: 'Platform',
};

const TONE_CLASS: Record<IconTone, string> = {
  blue: 'bg-blue-50 text-blue-600 ring-blue-100',
  violet: 'bg-violet-50 text-violet-600 ring-violet-100',
  emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  amber: 'bg-amber-50 text-amber-600 ring-amber-100',
  rose: 'bg-rose-50 text-rose-600 ring-rose-100',
  slate: 'bg-slate-100 text-slate-600 ring-slate-200',
};

function metaFor(action: string) {
  return (
    ACTIONS[action] ?? {
      label: action
        .toLowerCase()
        .split('_')
        .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
        .join(' '),
      icon: ScrollText,
      tone: 'slate' as IconTone,
      group: 'platform' as Group,
    }
  );
}

const PAGE_SIZE = 25;

export function AuditLogSection() {
  const navigate = useNavigate();
  const log = useAsyncData(() => services.admin.listAuditLog(), []);
  const [group, setGroup] = useState<Group>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);

  const entries = useMemo(() => log.data ?? [], [log.data]);
  const counts = useMemo(() => {
    const c: Record<Group, number> = { all: entries.length, users: 0, tutors: 0, sessions: 0, reviews: 0, platform: 0 };
    for (const e of entries) c[metaFor(e.action).group] += 1;
    return c;
  }, [entries]);
  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return entries.filter((e) => {
      const meta = metaFor(e.action);
      if (group !== 'all' && meta.group !== group) return false;
      return (
        !needle ||
        `${meta.label} ${e.adminName} ${e.targetLabel ?? ''} ${e.details ?? ''}`.toLowerCase().includes(needle)
      );
    });
  }, [entries, group, search]);

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const rows = visible.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const openTarget = (e: AuditEntry) => {
    if (!e.targetId) return;
    if (e.targetType === 'USER') navigate({ pathname: '/admin', search: `?section=users&user=${e.targetId}` });
    else if (e.targetType === 'SESSION') navigate({ pathname: '/admin', search: `?section=sessions&session=${e.targetId}` });
    else if (e.targetType === 'REVIEW') navigate({ pathname: '/admin', search: '?section=reviews' });
    else if (e.targetType === 'ANNOUNCEMENT') navigate({ pathname: '/admin', search: '?section=announcements' });
    else if (e.targetType === 'SETTINGS') navigate({ pathname: '/admin', search: '?section=settings' });
    else return;
    window.scrollTo({ top: 0 });
  };
  const linkable = (e: AuditEntry) =>
    !!e.targetId && ['USER', 'SESSION', 'REVIEW', 'ANNOUNCEMENT', 'SETTINGS'].includes(e.targetType);

  const exportCsv = () =>
    downloadCsv(
      'tutorug-audit-log.csv',
      toCsv(
        ['Time', 'Action', 'Admin', 'Target type', 'Target', 'Target ID', 'Details'],
        visible.map((e) => [
          e.createdAt ?? '',
          metaFor(e.action).label,
          e.adminName,
          e.targetType,
          e.targetLabel ?? '',
          e.targetId ?? '',
          e.details ?? '',
        ]),
      ),
    );

  return (
    <div>
      <AdminCard
        title="Admin actions"
        description="Every change an admin makes is recorded here, newest first (up to 500 entries)."
        actions={
          <AdminButton icon={Download} onClick={exportCsv} disabled={visible.length === 0}>
            Export CSV
          </AdminButton>
        }
        bodyClassName="p-0"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center">
          <div className="relative lg:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              className="admin-input pl-9"
              placeholder="Search admin, target or details"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              aria-label="Search audit log"
            />
          </div>
          <FilterChips
            label="Action type"
            value={group}
            onChange={(g) => {
              setGroup(g);
              setPage(0);
            }}
            options={(Object.keys(GROUP_LABEL) as Group[]).map((g) => ({ value: g, label: GROUP_LABEL[g], count: counts[g] }))}
          />
        </div>

        {log.error && !log.data ? (
          <div className="p-5">
            <AdminError error={log.error} onRetry={log.reload} title="Could not load the audit log" />
          </div>
        ) : log.loading && !log.data ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <AdminSkeleton key={i} className="h-14" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState icon={ScrollText} title={entries.length === 0 ? 'No admin actions yet' : 'No matching entries'}>
            {entries.length === 0 ? 'Suspensions, refunds, verifications and other changes will be listed here.' : 'Try a different search or filter.'}
          </EmptyState>
        ) : (
          <>
            <ol className="divide-y divide-slate-100">
              {rows.map((e) => {
                const meta = metaFor(e.action);
                const Icon = meta.icon;
                return (
                  <li key={e.id} className="flex gap-3 px-5 py-3.5 transition hover:bg-slate-50/70 sm:gap-4">
                    <span className={cn('mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1', TONE_CLASS[meta.tone])}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-700">
                        <span className="font-semibold text-slate-900">{e.adminName}</span>{' '}
                        <span className="lowercase">{meta.label}</span>
                        {e.targetLabel || e.targetId ? (
                          <>
                            {' '}
                            {linkable(e) ? (
                              <button
                                type="button"
                                onClick={() => openTarget(e)}
                                className="inline text-left font-medium text-[#2563eb] hover:underline"
                              >
                                {e.targetLabel ?? e.targetId}
                              </button>
                            ) : (
                              <span className="font-medium text-slate-900">{e.targetLabel ?? e.targetId}</span>
                            )}
                          </>
                        ) : null}
                      </p>
                      {e.details ? <p className="mt-0.5 break-words text-xs text-slate-500">{e.details}</p> : null}
                    </div>
                    <div className="shrink-0 text-right">
                      <time dateTime={e.createdAt ?? undefined} className="block text-xs font-medium text-slate-600 tabular-nums">
                        {relativeTime(e.createdAt)}
                      </time>
                      <span className="hidden text-[11px] text-slate-400 tabular-nums sm:block">{absoluteTime(e.createdAt)}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              <span className="tabular-nums">
                {safePage * PAGE_SIZE + 1}–{Math.min(visible.length, (safePage + 1) * PAGE_SIZE)} of {visible.length}
              </span>
              <div className={cn('flex gap-2', visible.length <= PAGE_SIZE && 'hidden')}>
                <AdminButton size="sm" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                  Previous
                </AdminButton>
                <AdminButton size="sm" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>
                  Next
                </AdminButton>
              </div>
            </div>
          </>
        )}
      </AdminCard>
    </div>
  );
}
