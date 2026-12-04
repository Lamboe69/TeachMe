import { throwAppError } from '@/utils/apiError';
import { PLATFORM_FEE_PERCENT } from '@/app/config';
import { getDb, saveDb, findUserById } from './db';
import type { TutorSummary, Wallet, WalletTransaction } from '@/types';
import type { AdminSession, AdminStats, AdminUser } from '../admin.types';

function delay(ms = 300): Promise<void> {
  return new Promise((resolve) => { window.setTimeout(resolve, ms); });
}

function requireAdmin(): void {
  const db = getDb();
  const user = db.currentUserId ? findUserById(db.currentUserId) : null;
  if (!user || user.role !== 'ADMIN') throwAppError(403, 'Admin access required.');
}

export async function getStats(): Promise<AdminStats> {
  await delay();
  requireAdmin();
  const db = getDb();

  const completed = db.sessions.filter((s) => s.status === 'COMPLETED');
  const cancelled = db.sessions.filter((s) => s.status === 'CANCELLED');

  const sessionRevenue = completed.reduce((sum, s) => {
    return sum + Math.round(((s.fee ?? 0) * PLATFORM_FEE_PERCENT) / 100);
  }, 0);

  const penaltyRevenue = db.transactions
    .filter((t) => t.userId === 'admin-001' && t.type === 'CANCELLATION_PENALTY')
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const withdrawals = db.transactions
    .filter((t) => t.userId === 'admin-001' && t.type === 'WITHDRAWAL')
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const totalRevenue = sessionRevenue + penaltyRevenue - withdrawals;

  const pendingEscrow = Object.values(db.escrows)
    .filter((e) => e.status === 'HELD')
    .reduce((sum, e) => sum + e.amount, 0);

  return {
    totalRevenue,
    pendingEscrow,
    totalSessions: db.sessions.length,
    completedSessions: completed.length,
    cancelledSessions: cancelled.length,
    activeTutors: new Set(db.sessions.map((s) => s.tutor.id)).size,
    totalStudents: new Set(db.sessions.map((s) => s.student.id)).size,
    totalUsers: db.users.filter((u) => u.role !== 'ADMIN').length,
    platformWalletBalance: db.wallets['admin-001']?.availableBalance ?? 0,
  };
}

export async function listUsers(): Promise<AdminUser[]> {
  await delay();
  requireAdmin();
  const db = getDb();
  return db.users
    .filter((u) => u.role !== 'ADMIN')
    .map(({ password: _pw, ...safe }) => ({
      ...safe,
      wallet: db.wallets[safe.id] ?? null,
      sessionCount: db.sessions.filter(
        (s) => s.student.id === safe.id || s.tutor.id === safe.id,
      ).length,
    }))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

export async function listSessions(): Promise<AdminSession[]> {
  await delay();
  requireAdmin();
  const db = getDb();
  return db.sessions
    .map((s) => ({ ...s, platformFee: Math.round(((s.fee ?? 0) * PLATFORM_FEE_PERCENT) / 100) }))
    .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
}

export async function listTransactions(): Promise<WalletTransaction[]> {
  await delay();
  requireAdmin();
  const db = getDb();
  return [...db.transactions].sort(
    (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
  );
}

export async function getPlatformWallet(): Promise<Wallet> {
  await delay(150);
  requireAdmin();
  const db = getDb();
  return db.wallets['admin-001'] ?? {
    userId: 'admin-001', availableBalance: 0, escrowBalance: 0,
    debtBalance: 0, acceptedCancellationCount: 0, currency: 'UGX',
    updatedAt: new Date().toISOString(),
  };
}

export async function withdrawPlatformFunds(amount: number, phone: string): Promise<Wallet> {
  await delay(800);
  requireAdmin();
  const db = getDb();
  const wallet = db.wallets['admin-001'];
  if (!wallet) throwAppError(404, 'Platform wallet not found.');
  if (amount < 1000) throwAppError(400, 'Minimum withdrawal is UGX 1,000.');
  if (amount > wallet.availableBalance) throwAppError(400, 'Amount exceeds available balance.');

  wallet.availableBalance -= amount;
  wallet.updatedAt = new Date().toISOString();
  db.transactions.unshift({
    id: `txn-admin-${Date.now()}`,
    userId: 'admin-001',
    type: 'WITHDRAWAL',
    amount: -amount,
    balanceAfter: wallet.availableBalance,
    sessionId: null,
    description: `Platform revenue withdrawal to ${phone}`,
    reference: `ADMIN-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    createdAt: new Date().toISOString(),
  });
  saveDb();
  return { ...wallet };
}

export async function getTutors(): Promise<TutorSummary[]> {
  await delay(200);
  requireAdmin();
  return getDb().tutors;
}

export interface MonthlyRevenue {
  month: string;
  revenue: number;
  sessions: number;
}

export async function getMonthlyRevenue(): Promise<MonthlyRevenue[]> {
  await delay(150);
  requireAdmin();
  const db = getDb();
  const map = new Map<string, { revenue: number; sessions: number }>();
  for (const s of db.sessions) {
    if (s.status !== 'COMPLETED') continue;
    const d = new Date(s.updatedAt ?? s.createdAt ?? Date.now());
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const prev = map.get(key) ?? { revenue: 0, sessions: 0 };
    map.set(key, {
      revenue: prev.revenue + Math.round(((s.fee ?? 0) * PLATFORM_FEE_PERCENT) / 100),
      sessions: prev.sessions + 1,
    });
  }
  // Ensure last 6 months always appear
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!map.has(key)) map.set(key, { revenue: 0, sessions: 0 });
  }
  const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([key, v]) => ({
      month: MONTH_NAMES[Number(key.split('-')[1]) - 1],
      ...v,
    }));
}
