/**
 * Pure helpers that turn admin API data into chart series. Kept free of React
 * so they can be unit tested and reused across the admin sections.
 */
import type { SessionStatus, WalletTransaction } from '@/types';
import type { AdminSession, AdminUser } from '@/services/admin.types';

export const ADMIN_TIME_ZONE = 'Africa/Kampala';

const dayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: ADMIN_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** `YYYY-MM-DD` in Kampala time, or null for a missing/invalid date. */
export function dayKey(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return dayKeyFormat.format(date);
}

/** `YYYY-MM` in Kampala time. */
export function monthKey(value: string | null | undefined): string | null {
  return dayKey(value)?.slice(0, 7) ?? null;
}

const SHORT_MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return `${SHORT_MONTH[(month ?? 1) - 1]} ${String(year).slice(2)}`;
}

/** The last `count` month keys ending with the month containing `now`. */
export function lastMonths(count: number, now: Date = new Date()): string[] {
  const current = dayKeyFormat.format(now).slice(0, 7);
  const [year, month] = current.split('-').map(Number);
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(year, month - 1 - i, 1));
    keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return keys;
}

/** The last `count` day keys ending today (Kampala). */
export function lastDays(count: number, now: Date = new Date()): string[] {
  const today = dayKeyFormat.format(now);
  const [y, m, d] = today.split('-').map(Number);
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(Date.UTC(y, m - 1, d - i));
    keys.push(date.toISOString().slice(0, 10));
  }
  return keys;
}

export function dayLabel(key: string): string {
  const [, month, day] = key.split('-').map(Number);
  return `${day} ${SHORT_MONTH[month - 1]}`;
}

export interface Point {
  key: string;
  label: string;
  value: number;
}

/** New bookings per day over the last `days` days (by request time). */
export function bookingsPerDay(sessions: AdminSession[], days = 30, now?: Date): Point[] {
  const keys = lastDays(days, now);
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const s of sessions) {
    const k = dayKey(s.createdAt);
    if (k && counts.has(k)) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return keys.map((k) => ({ key: k, label: dayLabel(k), value: counts.get(k) ?? 0 }));
}

/** Platform income (fees + penalty shares) per month, from the platform ledger. */
export function revenuePerMonth(ledger: WalletTransaction[], months = 6, now?: Date): Point[] {
  const keys = lastMonths(months, now);
  const totals = new Map(keys.map((k) => [k, 0]));
  for (const t of ledger) {
    if (t.amount <= 0) continue;
    const k = monthKey(t.createdAt);
    if (k && totals.has(k)) totals.set(k, (totals.get(k) ?? 0) + t.amount);
  }
  return keys.map((k) => ({ key: k, label: monthLabel(k), value: totals.get(k) ?? 0 }));
}

/** Platform balance after each ledger entry, oldest first. */
export function balanceOverTime(ledger: WalletTransaction[]): Point[] {
  return [...ledger]
    .filter((t) => t.createdAt)
    .sort((a, b) => new Date(a.createdAt!).getTime() - new Date(b.createdAt!).getTime())
    .map((t) => ({
      key: t.id,
      label: new Date(t.createdAt!).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: ADMIN_TIME_ZONE,
      }),
      value: t.balanceAfter,
    }));
}

export interface GroupedPoint {
  key: string;
  label: string;
  values: number[];
}

/** New students and tutors per month (two series, in that order). */
export function signupsPerMonth(users: AdminUser[], months = 6, now?: Date): GroupedPoint[] {
  const keys = lastMonths(months, now);
  const rows = new Map(keys.map((k) => [k, [0, 0]]));
  for (const u of users) {
    const k = monthKey(u.createdAt);
    const row = k ? rows.get(k) : undefined;
    if (!row) continue;
    if (u.role === 'STUDENT') row[0] += 1;
    else if (u.role === 'TUTOR') row[1] += 1;
  }
  return keys.map((k) => ({ key: k, label: monthLabel(k), values: rows.get(k) ?? [0, 0] }));
}

/**
 * Session status groups, in a fixed order so each group keeps its colour
 * whatever the counts are. Cancelled and declined share one group.
 */
export const STATUS_GROUPS: Array<{ key: string; label: string; statuses: SessionStatus[] }> = [
  { key: 'completed', label: 'Completed', statuses: ['COMPLETED'] },
  { key: 'confirmed', label: 'Confirmed', statuses: ['ACCEPTED'] },
  { key: 'requested', label: 'Awaiting tutor', statuses: ['REQUESTED'] },
  { key: 'disputed', label: 'Under review', statuses: ['DISPUTED'] },
  { key: 'cancelled', label: 'Cancelled or declined', statuses: ['CANCELLED', 'REJECTED'] },
];

export function statusBreakdown(sessions: AdminSession[]): Array<{ key: string; label: string; value: number }> {
  return STATUS_GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    value: sessions.filter((s) => group.statuses.includes(s.status)).length,
  }));
}

export interface RankedItem {
  key: string;
  label: string;
  value: number;
  detail?: string;
}

/** Most-booked subjects by number of sessions (any status). */
export function topSubjects(sessions: AdminSession[], limit = 6): RankedItem[] {
  const counts = new Map<string, number>();
  for (const s of sessions) {
    const subject = s.subject?.trim() || 'Other';
    counts.set(subject, (counts.get(subject) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([label, value]) => ({ key: label, label, value }));
}

/** Tutors ranked by the value of their completed sessions (what students paid). */
export function topTutorsByEarnings(sessions: AdminSession[], limit = 6): RankedItem[] {
  const totals = new Map<string, { name: string; value: number; count: number }>();
  for (const s of sessions) {
    if (s.status !== 'COMPLETED') continue;
    const entry = totals.get(s.tutor.id) ?? { name: s.tutor.fullName, value: 0, count: 0 };
    entry.value += s.fee ?? 0;
    entry.count += 1;
    totals.set(s.tutor.id, entry);
  }
  return [...totals.entries()]
    .sort((a, b) => b[1].value - a[1].value)
    .slice(0, limit)
    .map(([key, v]) => ({
      key,
      label: v.name,
      value: v.value,
      detail: `${v.count} completed session${v.count === 1 ? '' : 's'}`,
    }));
}

/** Requests the tutor has not answered for more than `hours` hours. */
export function staleRequests(sessions: AdminSession[], hours = 24, now: Date = new Date()): AdminSession[] {
  const cutoff = now.getTime() - hours * 3_600_000;
  return sessions.filter(
    (s) => s.status === 'REQUESTED' && s.createdAt && new Date(s.createdAt).getTime() < cutoff,
  );
}

/** Percent change between the last two points, or null when it is not meaningful. */
export function changeVsPrevious(points: Point[]): number | null {
  if (points.length < 2) return null;
  const previous = points[points.length - 2].value;
  const current = points[points.length - 1].value;
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

/**
 * Month-to-date income vs the same days of last month (Kampala time), in percent.
 * Comparing a part-month with a whole month would always look like a drop.
 * Null when last month had nothing in that window.
 */
export function monthToDateChange(ledger: WalletTransaction[], now: Date = new Date()): number | null {
  const today = dayKeyFormat.format(now); // YYYY-MM-DD
  const [y, m, d] = today.split('-').map(Number);
  const prevY = m === 1 ? y - 1 : y;
  const prevM = m === 1 ? 12 : m - 1;
  const thisMonth = today.slice(0, 7);
  const prevMonth = `${prevY}-${String(prevM).padStart(2, '0')}`;
  let current = 0;
  let previous = 0;
  for (const t of ledger) {
    if (t.amount <= 0) continue;
    const k = dayKey(t.createdAt);
    if (!k || Number(k.slice(8, 10)) > d) continue;
    if (k.startsWith(thisMonth)) current += t.amount;
    else if (k.startsWith(prevMonth)) previous += t.amount;
  }
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

/** Rounded "nice" axis ticks from 0 to at least `max`. */
export function niceTicks(max: number, count = 4): number[] {
  if (!Number.isFinite(max) || max <= 0) return [0, 1];
  const rough = max / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  // Everything charted here (counts, whole shillings) is an integer, so never step below 1.
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? rough);
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.0001; v += step) ticks.push(Math.round(v * 1000) / 1000);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

/** 1,284 / 12.9K / 4.2M */
export function compactNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs < 10_000) return Math.round(value).toLocaleString('en-US');
  if (abs < 1_000_000) return `${(value / 1000).toFixed(abs < 100_000 ? 1 : 0).replace(/\.0$/, '')}K`;
  return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}

/**
 * Fuzzy score: every character of `query` must appear in `text` in order.
 * Contiguous runs and word starts score higher. Returns -1 for no match.
 */
export function fuzzyScore(query: string, text: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const t = text.toLowerCase();
  const direct = t.indexOf(q);
  if (direct >= 0) return 1000 - direct + (direct === 0 || /\s/.test(t[direct - 1] ?? '') ? 200 : 0);
  let score = 0;
  let ti = 0;
  let run = 0;
  for (const ch of q) {
    if (ch === ' ') continue;
    const found = t.indexOf(ch, ti);
    if (found < 0) return -1;
    run = found === ti ? run + 1 : 0;
    score += 1 + run * 2 + (found === 0 || /\s/.test(t[found - 1] ?? '') ? 3 : 0);
    ti = found + 1;
  }
  return score;
}

/** "just now", "5m ago", "3h ago", "yesterday", "4d ago", then a short date. */
export function relativeTime(value: string | null | undefined, now: Date = new Date()): string {
  if (!value) return '';
  const date = new Date(value);
  const ms = now.getTime() - date.getTime();
  if (Number.isNaN(ms)) return '';
  const future = ms < 0;
  const abs = Math.abs(ms);
  const minutes = Math.round(abs / 60_000);
  const wrap = (s: string) => (future ? `in ${s}` : `${s} ago`);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return wrap(`${minutes}m`);
  const hours = Math.round(minutes / 60);
  if (hours < 24) return wrap(`${hours}h`);
  const days = Math.round(hours / 24);
  if (days === 1) return future ? 'tomorrow' : 'yesterday';
  if (days < 7) return wrap(`${days}d`);
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
    timeZone: ADMIN_TIME_ZONE,
  });
}

/** Full date and time in Kampala, e.g. "17 Dec 2026, 14:05". */
export function absoluteTime(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: ADMIN_TIME_ZONE,
  });
}

/** "Good morning" / "Good afternoon" / "Good evening" by Kampala time. */
export function greeting(now: Date = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: ADMIN_TIME_ZONE }).format(now),
  );
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Sum of a window of the last `days` days and the window before it. */
export function windowTotals(points: Point[], days: number): { current: number; previous: number; delta: number | null } {
  const current = points.slice(-days).reduce((s, p) => s + p.value, 0);
  const previous = points.slice(-2 * days, -days).reduce((s, p) => s + p.value, 0);
  return { current, previous, delta: previous === 0 ? null : ((current - previous) / previous) * 100 };
}

/** Platform income per day (positive ledger entries) over the last `days` days. */
export function revenuePerDay(ledger: WalletTransaction[], days = 30, now?: Date): Point[] {
  const keys = lastDays(days, now);
  const totals = new Map(keys.map((k) => [k, 0]));
  for (const t of ledger) {
    if (t.amount <= 0) continue;
    const k = dayKey(t.createdAt);
    if (k && totals.has(k)) totals.set(k, (totals.get(k) ?? 0) + t.amount);
  }
  return keys.map((k) => ({ key: k, label: dayLabel(k), value: totals.get(k) ?? 0 }));
}

/** Sign-ups per day over the last `days` days. */
export function signupsPerDay(users: AdminUser[], days = 30, now?: Date): Point[] {
  const keys = lastDays(days, now);
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const u of users) {
    const k = dayKey(u.createdAt);
    if (k && counts.has(k)) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return keys.map((k) => ({ key: k, label: dayLabel(k), value: counts.get(k) ?? 0 }));
}

export const LEDGER_TYPE_LABELS: Record<string, string> = {
  PLATFORM_FEE: 'Platform fees',
  CANCELLATION_PENALTY: 'Penalty shares',
  CANCELLATION_COMPENSATION: 'Compensation',
  PENALTY_DEBT: 'Penalty debt',
  WITHDRAWAL: 'Payouts',
  ADJUSTMENT: 'Adjustments',
  TOP_UP: 'Top-ups',
  SESSION_PAYMENT: 'Session payments',
  SESSION_EARNING: 'Session earnings',
  REFUND: 'Refunds',
};

export function ledgerTypeLabel(type: string): string {
  return (
    LEDGER_TYPE_LABELS[type] ??
    type
      .toLowerCase()
      .split('_')
      .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
      .join(' ')
  );
}

/** Money in and money out per ledger entry type, largest flow first. */
export function ledgerByType(ledger: WalletTransaction[]): Array<{ type: string; label: string; incoming: number; outgoing: number; count: number }> {
  const rows = new Map<string, { type: string; label: string; incoming: number; outgoing: number; count: number }>();
  for (const t of ledger) {
    const row = rows.get(t.type) ?? { type: t.type, label: ledgerTypeLabel(t.type), incoming: 0, outgoing: 0, count: 0 };
    if (t.amount >= 0) row.incoming += t.amount;
    else row.outgoing += -t.amount;
    row.count += 1;
    rows.set(t.type, row);
  }
  return [...rows.values()].sort((a, b) => b.incoming + b.outgoing - (a.incoming + a.outgoing));
}

/** Tutors who have not been verified yet (and are not suspended). */
export function unverifiedTutors(users: AdminUser[]): AdminUser[] {
  return users.filter((u) => u.role === 'TUTOR' && !u.verified && !u.suspended);
}

export type ActivityKind = 'signup' | 'booking' | 'completed' | 'cancelled' | 'disputed' | 'ledger-in' | 'ledger-out';

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  at: string;
  title: string;
  detail: string;
  /** Query string for the admin page, e.g. "?section=users&user=u1". */
  link: string | null;
}

/** Recent sign-ups, session changes and ledger rows merged into one timeline, newest first. */
export function activityFeed(
  users: AdminUser[],
  sessions: AdminSession[],
  ledger: WalletTransaction[],
  limit = 12,
): ActivityItem[] {
  const items: ActivityItem[] = [];
  for (const u of users) {
    if (!u.createdAt || u.role === 'ADMIN') continue;
    items.push({
      id: `u-${u.id}`,
      kind: 'signup',
      at: u.createdAt,
      title: `${u.fullName} joined as a ${u.role === 'TUTOR' ? 'tutor' : 'student'}`,
      detail: u.email,
      link: `?section=users&user=${u.id}`,
    });
  }
  for (const s of sessions) {
    const link = `?section=sessions&session=${s.id}`;
    const pair = `${s.student.fullName} → ${s.tutor.fullName}`;
    if (s.createdAt) {
      items.push({ id: `s-${s.id}`, kind: 'booking', at: s.createdAt, title: `New booking: ${s.subject}`, detail: pair, link });
    }
    const changed = s.updatedAt ?? null;
    if (changed && changed !== s.createdAt) {
      if (s.status === 'COMPLETED') {
        items.push({ id: `sc-${s.id}`, kind: 'completed', at: changed, title: `Session completed: ${s.subject}`, detail: pair, link });
      } else if (s.status === 'CANCELLED' || s.status === 'REJECTED') {
        items.push({
          id: `sx-${s.id}`,
          kind: 'cancelled',
          at: changed,
          title: `${s.status === 'REJECTED' ? 'Declined' : 'Cancelled'}: ${s.subject}`,
          detail: pair,
          link,
        });
      }
    }
    if (s.status === 'DISPUTED' && s.disputedAt) {
      items.push({
        id: `sd-${s.id}`,
        kind: 'disputed',
        at: s.disputedAt,
        title: `Dispute opened: ${s.subject}`,
        detail: s.disputeReason ?? pair,
        link: '?section=disputes',
      });
    }
  }
  for (const t of ledger) {
    if (!t.createdAt) continue;
    items.push({
      id: `l-${t.id}`,
      kind: t.amount >= 0 ? 'ledger-in' : 'ledger-out',
      at: t.createdAt,
      title: t.description,
      detail: `${t.amount >= 0 ? '+' : '−'}UGX ${Math.abs(t.amount).toLocaleString('en-US')}`,
      link: t.sessionId ? `?section=sessions&session=${t.sessionId}` : '?section=revenue',
    });
  }
  return items
    .filter((i) => !Number.isNaN(new Date(i.at).getTime()))
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, limit);
}
