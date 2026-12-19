import { useMemo, useState } from 'react';
import { Eye, EyeOff, MessageSquareQuote, PenLine, SearchX, Star, ThumbsDown, Users } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { services } from '@/services';
import { useAsyncData } from '@/hooks/useAsyncData';
import { cn } from '@/utils/cn';
import { toAppError } from '@/utils/apiError';
import { formatDate } from '@/utils/format';
import type { AdminReview } from '@/services/admin.types';
import { AdminButton, AdminError, useAdminToast } from './ui';
import { UserDrawer } from './UserDrawer';
import {
  EmptyState,
  ExportButton,
  FilterChips,
  Kpi,
  KpiGrid,
  OpsPanel,
  OpsPanelHeader,
  OpsSkeleton,
  Pagination,
  ReasonModal,
  SearchField,
  Stars,
} from './OpsKit';
import { downloadCsv } from './csv';
import { matchesSearch, plural, useDrawerParam, usePagination } from './OpsLib';

type Filter = 'ALL' | 'LOW' | 'HIDDEN';
const isLow = (r: AdminReview) => r.rating <= 2;

/** Moderation of tutor reviews: hide abusive or fake ones (they stop counting toward ratings), restore later. */
export function ReviewsSection({ onChanged }: { onChanged: () => void }) {
  const { toast } = useAdminToast();
  const reviews = useAsyncData(() => services.admin.listReviews(), []);
  const drawer = useDrawerParam('user');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [search, setSearch] = useState('');
  const [hiding, setHiding] = useState<AdminReview | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const all = useMemo(() => reviews.data ?? [], [reviews.data]);
  const visible = useMemo(
    () =>
      all.filter(
        (r) =>
          (filter === 'ALL' || (filter === 'LOW' ? isLow(r) : r.hidden)) &&
          matchesSearch(search, r.comment, r.subject, r.tutor.fullName, r.student.fullName),
      ),
    [all, filter, search],
  );
  const pager = usePagination(visible, 20);

  const stats = useMemo(() => {
    const shown = all.filter((r) => !r.hidden);
    const dist = [5, 4, 3, 2, 1].map((star) => ({ star, count: shown.filter((r) => Math.round(r.rating) === star).length }));
    const avg = shown.length ? shown.reduce((s, r) => s + r.rating, 0) / shown.length : null;
    const monthAgo = now - 30 * 86_400_000;
    const recent = shown.filter((r) => r.createdAt && new Date(r.createdAt).getTime() >= monthAgo);
    return {
      shown: shown.length,
      dist,
      avg,
      hidden: all.length - shown.length,
      low: all.filter(isLow).length,
      recent: recent.length,
      recentAvg: recent.length ? recent.reduce((s, r) => s + r.rating, 0) / recent.length : null,
      commentRate: shown.length ? Math.round((shown.filter((r) => r.comment.trim()).length / shown.length) * 100) : null,
      tutors: new Set(shown.map((r) => r.tutor.id)).size,
    };
  }, [all, now]);

  if (reviews.error && !reviews.data) return <AdminError error={reviews.error} onRetry={reviews.reload} title="Could not load reviews" />;
  if (!reviews.data) return <OpsSkeleton kpis={4} />;

  const changed = () => {
    reviews.reload();
    onChanged();
  };

  if (all.length === 0) {
    return (
      <OpsPanel>
        <EmptyState icon={MessageSquareQuote} title="No reviews yet">
          Students can review a tutor once a session is completed. Reviews you hide here stop counting toward the tutor&apos;s rating.
        </EmptyState>
      </OpsPanel>
    );
  }

  const restore = async (r: AdminReview) => {
    setRestoring(r.id);
    try {
      await services.admin.restoreReview(r.id);
      toast(`Review restored on ${r.tutor.fullName}'s profile.`, 'success');
      changed();
    } catch (err) {
      toast(toAppError(err).message, 'error');
    } finally {
      setRestoring(null);
    }
  };

  const pick = (f: Filter) => {
    setFilter((cur) => (cur === f && f !== 'ALL' ? 'ALL' : f));
    pager.setPage(1);
  };
  const maxBar = Math.max(1, ...stats.dist.map((d) => d.count));

  const exportCsv = () =>
    downloadCsv(
      `tutorug-reviews-${new Date().toISOString().slice(0, 10)}.csv`,
      visible.map((r) => ({
        ID: r.id,
        Date: r.createdAt,
        Rating: r.rating,
        Tutor: r.tutor.fullName,
        Student: r.student.fullName,
        Subject: r.subject,
        Comment: r.comment,
        Hidden: r.hidden ? 'Yes' : 'No',
        'Hidden reason': r.hiddenReason,
      })),
    );

  return (
    <div className="space-y-5">
      <KpiGrid cols={4}>
        <Kpi label="Average rating" value={stats.avg === null ? '—' : stats.avg.toFixed(2)} hint={`across ${plural(stats.shown, 'visible review')}`} icon={Star} tone="amber" />
        <Kpi label="New in 30 days" value={stats.recent.toLocaleString('en-US')} hint={stats.recentAvg === null ? 'None this month' : `averaging ${stats.recentAvg.toFixed(1)}★`} icon={MessageSquareQuote} tone="blue" />
        <Kpi label="With a written comment" value={stats.commentRate === null ? '—' : `${stats.commentRate}%`} hint="of visible reviews" icon={PenLine} tone="violet" />
        <Kpi label="Tutors reviewed" value={stats.tutors.toLocaleString('en-US')} hint={stats.tutors ? `${(stats.shown / stats.tutors).toFixed(1)} reviews each on average` : 'No tutor has a review yet'} icon={Users} tone="green" />
      </KpiGrid>

      <div className="grid gap-5 xl:grid-cols-[18rem_1fr]">
        <OpsPanel className="self-start">
          <OpsPanelHeader title="Rating distribution" hint={`${plural(stats.shown, 'visible review')}${stats.hidden ? ` · ${stats.hidden} hidden` : ''}`} />
          <div className="space-y-2.5 p-5">
            {stats.dist.map((d) => (
              <div key={d.star} className="flex items-center gap-3 text-sm">
                <span className="inline-flex w-8 items-center gap-0.5 tabular-nums text-slate-600">
                  {d.star}<Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                </span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <span
                    className={cn('block h-full rounded-full', d.star <= 2 ? 'bg-rose-400' : d.star === 3 ? 'bg-amber-400' : 'bg-[#2563eb]')}
                    style={{ width: `${(d.count / maxBar) * 100}%` }}
                  />
                </span>
                <span className="w-8 text-right text-xs tabular-nums text-slate-500">{d.count}</span>
              </div>
            ))}
          </div>
        </OpsPanel>

        <OpsPanel>
          <div className="space-y-3 border-b border-slate-200/70 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <SearchField value={search} onChange={(v) => { setSearch(v); pager.setPage(1); }} placeholder="Search comment, tutor, student or subject" label="Search reviews" />
              <ExportButton onClick={exportCsv} disabled={visible.length === 0} />
            </div>
            <FilterChips<Filter>
              label="Filter reviews"
              value={filter}
              onChange={pick}
              options={[
                { value: 'ALL', label: 'All', count: all.length },
                { value: 'LOW', label: 'Low ratings', count: stats.low, icon: ThumbsDown },
                { value: 'HIDDEN', label: 'Hidden', count: stats.hidden, icon: EyeOff },
              ]}
            />
          </div>

          {visible.length === 0 ? (
            <EmptyState icon={all.length === 0 ? MessageSquareQuote : SearchX} title={all.length === 0 ? 'No reviews yet' : 'No reviews match'}>
              {all.length === 0 ? 'Students review tutors after a completed session.' : 'Try a different search or filter.'}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pager.pageRows.map((r) => (
                <li key={r.id} className={cn('relative px-5 py-4', r.hidden && 'bg-slate-50/80')}>
                  {r.hidden ? <span className="absolute inset-y-0 left-0 w-1 bg-slate-300" aria-hidden="true" /> : isLow(r) ? <span className="absolute inset-y-0 left-0 w-1 bg-rose-300" aria-hidden="true" /> : null}
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Stars rating={r.rating} />
                        <span className="text-xs font-medium tabular-nums text-slate-700">{r.rating.toFixed(1)}</span>
                        {r.subject ? <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{r.subject}</span> : null}
                        <span className="text-xs text-slate-400">{formatDate(r.createdAt)}</span>
                        {r.hidden ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
                            <EyeOff className="h-3 w-3" aria-hidden="true" />Hidden
                          </span>
                        ) : null}
                      </div>
                      <p className={cn('mt-2 text-sm leading-relaxed', r.hidden ? 'text-slate-500' : 'text-slate-800', !r.comment && 'italic text-slate-400')}>
                        {r.comment ? `“${r.comment}”` : 'No comment.'}
                      </p>
                      {r.hidden && r.hiddenReason ? (
                        <p className="mt-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-xs text-slate-600">
                          <span className="font-medium">Hidden because:</span> {r.hiddenReason}
                        </p>
                      ) : null}
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
                        <PersonLink label="by" name={r.student.fullName} src={r.student.avatarUrl} onClick={() => drawer.open(r.student.id)} />
                        <PersonLink label="for tutor" name={r.tutor.fullName} src={r.tutor.avatarUrl} onClick={() => drawer.open(r.tutor.id)} />
                      </div>
                    </div>
                    <div className="shrink-0">
                      {r.hidden ? (
                        <AdminButton icon={Eye} loading={restoring === r.id} onClick={() => restore(r)}>Restore</AdminButton>
                      ) : (
                        <AdminButton icon={EyeOff} onClick={() => setHiding(r)}>Hide</AdminButton>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Pagination page={pager.page} pageCount={pager.pageCount} total={pager.total} pageSize={pager.pageSize} onPage={pager.setPage} noun="reviews" />
        </OpsPanel>
      </div>

      <ReasonModal
        open={!!hiding}
        title="Hide this review?"
        description={hiding ? `It disappears from ${hiding.tutor.fullName}'s profile and stops counting toward their rating. You can restore it later.` : undefined}
        confirmLabel="Hide review"
        placeholder="e.g. Abusive language, not about the session"
        onClose={() => setHiding(null)}
        onConfirm={async (reason) => {
          if (!hiding) return;
          await services.admin.hideReview(hiding.id, reason);
          toast('Review hidden.', 'success');
          setHiding(null);
          changed();
        }}
      >
        {hiding ? (
          <div className="rounded-xl bg-slate-50 p-3 text-sm">
            <Stars rating={hiding.rating} />
            <p className="mt-1 line-clamp-3 text-slate-700">{hiding.comment || 'No comment.'}</p>
          </div>
        ) : null}
      </ReasonModal>
      <UserDrawer userId={drawer.id} onClose={drawer.close} onChanged={changed} />
    </div>
  );
}

function PersonLink({ label, name, src, onClick }: { label: string; name: string; src: string | null; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2 hover:bg-blue-50">
      <Avatar name={name} src={src} size="sm" />
      <span>
        {label} <span className="font-medium text-slate-800 group-hover:text-[#2563eb]">{name}</span>
      </span>
    </button>
  );
}
