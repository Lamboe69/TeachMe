import { describe, expect, it } from 'vitest';
import type { WalletTransaction } from '@/types';
import type { AdminSession, AdminUser } from '@/services/admin.types';
import {
  monthToDateChange,
  bookingsPerDay,
  changeVsPrevious,
  compactNumber,
  dayKey,
  lastMonths,
  niceTicks,
  revenuePerMonth,
  signupsPerMonth,
  statusBreakdown,
  topSubjects,
  topTutorsByEarnings,
  activityFeed,
  fuzzyScore,
  ledgerByType,
  relativeTime,
  windowTotals,
} from './analytics';

const NOW = new Date('2026-12-17T09:00:00Z');

function session(overrides: Partial<AdminSession>): AdminSession {
  return {
    id: Math.random().toString(36).slice(2),
    student: { id: 's1', fullName: 'Mary', email: 'm@e.com', role: 'STUDENT', phone: null, bio: null, avatarUrl: null, createdAt: null },
    tutor: { id: 't1', fullName: 'Sarah', email: null, subjects: [], bio: null, hourlyRate: 20000, rating: null, reviewCount: 0, sessionCount: 0, yearsExperience: null, location: null, avatarUrl: null },
    subject: 'Physics',
    scheduledAt: '2026-12-20T10:00:00',
    durationMinutes: 60,
    status: 'REQUESTED',
    message: null,
    fee: 20000,
    notes: null,
    studentConfirmedAt: null,
    tutorConfirmedAt: null,
    hasReview: false,
    reviewId: null,
    createdAt: '2026-12-16T08:00:00Z',
    updatedAt: null,
    cancelledBy: null,
    cancellationReason: null,
    mutualCancelRequestedBy: null,
    disputedBy: null,
    disputedAt: null,
    disputeReason: null,
    disputeResolution: null,
    platformFee: 2000,
    ...overrides,
  };
}

function txn(amount: number, createdAt: string): WalletTransaction {
  return { id: createdAt + amount, userId: 'platform', type: 'PLATFORM_FEE', amount, balanceAfter: 0, sessionId: null, description: '', reference: null, createdAt };
}

function tx(overrides: Partial<WalletTransaction>): WalletTransaction {
  return { ...txn(1000, '2026-12-10T08:00:00Z'), ...overrides };
}

describe('admin analytics', () => {
  it('buckets dates in Kampala time, not UTC', () => {
    // 22:30 UTC on the 16th is 01:30 on the 17th in Kampala (UTC+3).
    expect(dayKey('2026-12-16T22:30:00Z')).toBe('2026-12-17');
    expect(dayKey(null)).toBeNull();
    expect(dayKey('not a date')).toBeNull();
  });

  it('lists the last months ending with the current one, across a year boundary', () => {
    expect(lastMonths(3, new Date('2027-01-10T00:00:00Z'))).toEqual(['2026-11', '2026-12', '2027-01']);
  });

  it('counts bookings per day with zero-filled days', () => {
    const points = bookingsPerDay([session({}), session({}), session({ createdAt: '2026-11-01T08:00:00Z' })], 7, NOW);
    expect(points).toHaveLength(7);
    expect(points.find((p) => p.key === '2026-12-16')?.value).toBe(2);
    expect(points.reduce((sum, p) => sum + p.value, 0)).toBe(2); // November is outside the window
  });

  it('sums only money in for revenue per month', () => {
    const points = revenuePerMonth([txn(2000, '2026-12-01T10:00:00Z'), txn(3000, '2026-12-05T10:00:00Z'), txn(-4000, '2026-12-06T10:00:00Z'), txn(1000, '2026-11-02T10:00:00Z')], 2, NOW);
    expect(points.map((p) => p.value)).toEqual([1000, 5000]);
    expect(changeVsPrevious(points)).toBe(400);
  });

  it('groups statuses in a fixed order and merges cancelled with declined', () => {
    const parts = statusBreakdown([session({ status: 'COMPLETED' }), session({ status: 'CANCELLED' }), session({ status: 'REJECTED' }), session({ status: 'DISPUTED' })]);
    expect(parts.map((p) => p.key)).toEqual(['completed', 'confirmed', 'requested', 'disputed', 'cancelled']);
    expect(parts.find((p) => p.key === 'cancelled')?.value).toBe(2);
  });

  it('ranks subjects and tutors', () => {
    const list = [
      session({ subject: 'Maths', status: 'COMPLETED', fee: 30000 }),
      session({ subject: 'Maths' }),
      session({ subject: 'Physics', status: 'COMPLETED', fee: 10000, tutor: { ...session({}).tutor, id: 't2', fullName: 'Brian' } }),
    ];
    expect(topSubjects(list)[0]).toMatchObject({ label: 'Maths', value: 2 });
    expect(topTutorsByEarnings(list).map((t) => [t.label, t.value])).toEqual([['Sarah', 30000], ['Brian', 10000]]);
  });

  it('counts student and tutor sign-ups per month', () => {
    const users = [
      { role: 'STUDENT', createdAt: '2026-12-02T10:00:00Z' },
      { role: 'TUTOR', createdAt: '2026-12-03T10:00:00Z' },
      { role: 'STUDENT', createdAt: '2026-11-03T10:00:00Z' },
    ] as AdminUser[];
    expect(signupsPerMonth(users, 2, NOW).map((r) => r.values)).toEqual([[1, 0], [1, 1]]);
  });

  it('formats axis ticks and compact numbers', () => {
    expect(niceTicks(37)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(2)).toEqual([0, 1, 2]);
    expect(compactNumber(1284)).toBe('1,284');
    expect(compactNumber(12_900)).toBe('12.9K');
    expect(compactNumber(4_200_000)).toBe('4.2M');
  });
});

describe('relativeTime', () => {
  it('describes recent and older moments', () => {
    expect(relativeTime('2026-12-17T08:59:40Z', NOW)).toBe('just now');
    expect(relativeTime('2026-12-17T08:30:00Z', NOW)).toBe('30m ago');
    expect(relativeTime('2026-12-17T04:00:00Z', NOW)).toBe('5h ago');
    expect(relativeTime('2026-12-16T09:00:00Z', NOW)).toBe('yesterday');
    expect(relativeTime('2026-12-13T09:00:00Z', NOW)).toBe('4d ago');
    expect(relativeTime('2026-11-01T09:00:00Z', NOW)).toBe('1 Nov');
    expect(relativeTime(null, NOW)).toBe('');
  });
});

describe('fuzzyScore', () => {
  it('matches in-order characters and ranks direct hits first', () => {
    expect(fuzzyScore('sar', 'Sarah Nakato')).toBeGreaterThan(fuzzyScore('snk', 'Sarah Nakato'));
    expect(fuzzyScore('snk', 'Sarah Nakato')).toBeGreaterThan(0);
    expect(fuzzyScore('xyz', 'Sarah Nakato')).toBe(-1);
  });
});

describe('windowTotals', () => {
  it('compares the last window with the one before', () => {
    const points = [1, 1, 2, 2].map((value, i) => ({ key: String(i), label: String(i), value }));
    expect(windowTotals(points, 2)).toEqual({ current: 4, previous: 2, delta: 100 });
  });
});

describe('ledgerByType', () => {
  it('splits money in and out per type', () => {
    const rows = ledgerByType([
      tx({ type: 'PLATFORM_FEE', amount: 3000 }),
      tx({ type: 'PLATFORM_FEE', amount: 2000 }),
      tx({ type: 'WITHDRAWAL', amount: -1000 }),
    ]);
    expect(rows[0]).toMatchObject({ type: 'PLATFORM_FEE', label: 'Platform fees', incoming: 5000, outgoing: 0, count: 2 });
    expect(rows[1]).toMatchObject({ type: 'WITHDRAWAL', incoming: 0, outgoing: 1000 });
  });
});

describe('activityFeed', () => {
  it('merges sessions and ledger rows newest first', () => {
    const feed = activityFeed(
      [],
      [session({ id: 'a', createdAt: '2026-12-16T08:00:00Z' })],
      [tx({ id: 'l1', createdAt: '2026-12-17T08:00:00Z', sessionId: 'a' })],
    );
    expect(feed.map((i) => i.id)).toEqual(['l-l1', 's-a']);
    expect(feed[0].link).toBe('?section=sessions&session=a');
  });
});

describe('monthToDateChange', () => {
  const tx = (createdAt: string, amount: number) =>
    ({ id: createdAt, userId: 'p', type: 'PLATFORM_FEE', amount, balanceAfter: 0, sessionId: null, description: '', reference: null, createdAt }) as const;
  it('compares only the same days of last month', () => {
    const now = new Date('2026-12-17T12:00:00+03:00');
    const ledger = [
      tx('2026-12-05T10:00:00+03:00', 8000),
      tx('2026-11-10T10:00:00+03:00', 4000),
      tx('2026-11-25T10:00:00+03:00', 30000), // after the 17th: ignored
    ];
    expect(monthToDateChange([...ledger], now)).toBe(100);
  });
  it('is null when last month had nothing in the window', () => {
    expect(monthToDateChange([tx('2026-12-02T10:00:00+03:00', 500)], new Date('2026-12-17T12:00:00+03:00'))).toBeNull();
  });
});
