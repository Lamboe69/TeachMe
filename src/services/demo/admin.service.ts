import type { AdminAssessment } from '../assessment.types';
import { adminAssessments } from './assessments.service';
import { throwAppError } from '@/utils/apiError';
import {
  createId,
  findUserById,
  getDb,
  recomputeTutorRating,
  saveDb,
  sessionFeePercent,
  type DemoReview,
  type DemoUser,
} from './db';
import type {
  Announcement,
  AnnouncementAudience,
  AnnouncementTone,
  Session,
  SessionMessage,
  TutorSummary,
  Wallet,
  WalletTransaction,
} from '@/types';
import type { DisputeOutcome } from '../types';
import { incompleteMessage, missingChecks } from '@/utils/tutorVetting';
import { ensureWallet, record, refundSessionFunds, releaseSessionEarnings } from './wallet.service';
import type {
  AdminReview,
  AdminSession,
  AdminStats,
  AdminUser,
  AdminUserDetail,
  AuditEntry,
  NewAnnouncement,
  PlatformSettings,
} from '../admin.types';

const PLATFORM_ID = 'admin-001';

function delay(ms = 300): Promise<void> {
  return new Promise((resolve) => { window.setTimeout(resolve, ms); });
}

function requireAdmin(): DemoUser {
  const db = getDb();
  const user = db.currentUserId ? findUserById(db.currentUserId) : null;
  if (!user || user.role !== 'ADMIN') throwAppError(403, 'Admin access required.');
  return user;
}

function newestFirst<T extends { createdAt: string | null }>(a: T, b: T): number {
  return new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime();
}

/** Same 3–500 character rule as the API. */
function requireReason(reason: string | undefined, label = 'a reason'): string {
  const text = (reason ?? '').trim();
  if (text.length < 3) {
    throwAppError(400, `Give ${label} of at least 3 characters.`, { reason: 'At least 3 characters.' });
  }
  if (text.length > 500) {
    throwAppError(400, 'Keep the reason under 500 characters.', { reason: 'At most 500 characters.' });
  }
  return text;
}

function appendAudit(
  admin: DemoUser,
  action: AuditEntry['action'],
  targetType: AuditEntry['targetType'],
  targetId: string | null,
  targetLabel: string | null,
  details: string | null = null,
): void {
  getDb().auditLog.unshift({
    id: createId('audit'),
    action,
    adminId: admin.id,
    adminName: admin.fullName,
    targetType,
    targetId,
    targetLabel,
    details,
    createdAt: new Date().toISOString(),
  });
}

function sessionLabel(session: Session): string {
  const when = new Date(session.scheduledAt);
  const date = Number.isNaN(when.getTime())
    ? ''
    : ` · ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
  return `${session.subject}${date}`;
}

function toAdminSession(session: Session): AdminSession {
  const percent = sessionFeePercent(session.id);
  return { ...session, platformFee: Math.round(((session.fee ?? 0) * percent) / 100) };
}

function toAdminUser(user: DemoUser): AdminUser {
  const db = getDb();
  const {
    password: _pw,
    suspended,
    suspendedReason,
    suspendedAt,
    ...safe
  } = user;
  const tutor = user.role === 'TUTOR' ? db.tutors.find((entry) => entry.id === user.id) : undefined;
  return {
    ...safe,
    wallet: db.wallets[user.id] ? { ...db.wallets[user.id] } : null,
    sessionCount: db.sessions.filter((s) => s.student.id === user.id || s.tutor.id === user.id).length,
    suspended: Boolean(suspended),
    suspendedReason: suspended ? (suspendedReason ?? null) : null,
    suspendedAt: suspended ? (suspendedAt ?? null) : null,
    verified: Boolean(tutor?.verified),
    featured: Boolean(tutor?.featured),
    tutor: tutor
      ? {
          subjects: [...tutor.subjects],
          hourlyRate: tutor.hourlyRate,
          rating: tutor.rating,
          reviewCount: tutor.reviewCount,
          location: tutor.location,
          yearsExperience: tutor.yearsExperience,
          availableDays: availableDays(tutor),
          assessedUnits: [...(tutor.assessedUnits ?? [])],
        }
      : null,
    vettingNote: tutor ? (db.vettingNotes?.[tutor.id]?.note ?? null) : null,
    vettingNoteAt: tutor ? (db.vettingNotes?.[tutor.id]?.at ?? null) : null,
  };
}

function availableDays(tutor: TutorSummary): number {
  return (tutor.availability ?? []).filter((slot) => slot.enabled).length;
}

function clearVettingNote(tutorId: string): void {
  const notes = getDb().vettingNotes;
  if (notes) delete notes[tutorId];
}

function toAdminReview(review: DemoReview): AdminReview {
  const db = getDb();
  const tutor = db.tutors.find((entry) => entry.id === review.tutorId);
  const tutorUser = findUserById(review.tutorId);
  const student = review.studentId ? findUserById(review.studentId) : undefined;
  const session = review.sessionId ? db.sessions.find((s) => s.id === review.sessionId) : undefined;
  return {
    id: review.id,
    sessionId: review.sessionId,
    subject: session?.subject ?? null,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    hidden: Boolean(review.hidden),
    hiddenReason: review.hidden ? (review.hiddenReason ?? null) : null,
    tutor: {
      id: review.tutorId,
      fullName: tutor?.fullName ?? tutorUser?.fullName ?? 'Unknown tutor',
      avatarUrl: tutor?.avatarUrl ?? tutorUser?.avatarUrl ?? null,
    },
    student: {
      id: review.studentId ?? '',
      fullName: student?.fullName ?? review.studentName ?? 'Former student',
      avatarUrl: student?.avatarUrl ?? null,
    },
  };
}

function findManagedUser(userId: string): DemoUser {
  const user = findUserById(userId);
  if (!user) throwAppError(404, 'We could not find that user.');
  return user;
}

function findTutorRecord(user: DemoUser, verb: string): TutorSummary {
  const tutor = user.role === 'TUTOR' ? getDb().tutors.find((entry) => entry.id === user.id) : undefined;
  if (!tutor) throwAppError(400, `Only tutor accounts can be ${verb}.`);
  return tutor;
}

export async function getStats(): Promise<AdminStats> {
  await delay();
  requireAdmin();
  const db = getDb();

  const completed = db.sessions.filter((s) => s.status === 'COMPLETED');
  const cancelled = db.sessions.filter((s) => s.status === 'CANCELLED');

  // Same definition as the API: everything the platform ledger received.
  const totalRevenue = db.transactions
    .filter((t) => t.userId === PLATFORM_ID && t.type === 'PLATFORM_FEE')
    .reduce((sum, t) => sum + t.amount, 0);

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
    platformWalletBalance: db.wallets[PLATFORM_ID]?.availableBalance ?? 0,
  };
}

export async function listUsers(): Promise<AdminUser[]> {
  await delay();
  requireAdmin();
  const db = getDb();
  return db.users
    .filter((u) => u.role !== 'ADMIN')
    .map(toAdminUser)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

export async function listSessions(): Promise<AdminSession[]> {
  await delay();
  requireAdmin();
  const db = getDb();
  return db.sessions
    .map(toAdminSession)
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

/** Demo platform ledger: the seeded admin wallet stands in for the platform account. */
export async function listPlatformTransactions(): Promise<WalletTransaction[]> {
  await delay();
  requireAdmin();
  return getDb()
    .transactions.filter((t) => t.userId === PLATFORM_ID)
    .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
}

export async function resolveDispute(
  sessionId: string,
  outcome: DisputeOutcome,
  note?: string,
): Promise<Session> {
  await delay(500);
  const admin = requireAdmin();
  const db = getDb();
  const session = db.sessions.find((s) => s.id === sessionId);
  if (!session) throwAppError(404, 'We could not find that session.');
  if (session.status !== 'DISPUTED') throwAppError(409, 'This session is not under dispute.');
  const suffix = note?.trim() ? `: ${note.trim()}` : '.';
  const now = new Date().toISOString();
  if (outcome === 'PAY_TUTOR') {
    session.status = 'COMPLETED';
    session.disputeResolution = `Resolved by admin in the tutor's favour${suffix}`;
    releaseSessionEarnings(session);
  } else {
    session.status = 'CANCELLED';
    session.cancelledBy = 'ADMIN';
    session.cancellationReason = 'DISPUTE_REFUND';
    session.disputeResolution = `Resolved by admin with a full refund to the student${suffix}`;
    refundSessionFunds(session);
  }
  session.updatedAt = now;
  appendAudit(
    admin,
    'DISPUTE_RESOLVED',
    'SESSION',
    session.id,
    sessionLabel(session),
    outcome === 'PAY_TUTOR' ? `Paid the tutor${suffix}` : `Refunded the student${suffix}`,
  );
  saveDb();
  return session;
}

export async function getPlatformWallet(): Promise<Wallet> {
  await delay(150);
  requireAdmin();
  const db = getDb();
  return db.wallets[PLATFORM_ID] ?? {
    userId: PLATFORM_ID, availableBalance: 0, escrowBalance: 0,
    debtBalance: 0, acceptedCancellationCount: 0, currency: 'UGX',
    updatedAt: new Date().toISOString(),
  };
}

export async function withdrawPlatformFunds(amount: number, phone: string): Promise<Wallet> {
  await delay(800);
  const admin = requireAdmin();
  const db = getDb();
  const wallet = db.wallets[PLATFORM_ID];
  if (!wallet) throwAppError(404, 'Platform wallet not found.');
  if (amount < 1000) throwAppError(400, 'Minimum withdrawal is UGX 1,000.');
  if (amount > wallet.availableBalance) throwAppError(400, 'Amount exceeds available balance.');

  wallet.availableBalance -= amount;
  wallet.updatedAt = new Date().toISOString();
  db.transactions.unshift({
    id: `txn-admin-${Date.now()}`,
    userId: PLATFORM_ID,
    type: 'WITHDRAWAL',
    amount: -amount,
    balanceAfter: wallet.availableBalance,
    sessionId: null,
    description: `Platform revenue withdrawal to ${phone}`,
    reference: `ADMIN-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    createdAt: new Date().toISOString(),
  });
  appendAudit(admin, 'PLATFORM_WITHDRAWAL', 'WALLET', PLATFORM_ID, 'Platform wallet',
    `UGX ${amount.toLocaleString('en-US')} to ${phone}`);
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
      revenue: prev.revenue + Math.round(((s.fee ?? 0) * sessionFeePercent(s.id)) / 100),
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

// ── user operations ──

export async function getUser(userId: string): Promise<AdminUserDetail> {
  await delay(250);
  requireAdmin();
  const db = getDb();
  const user = findManagedUser(userId);
  return {
    user: toAdminUser(user),
    sessions: db.sessions
      .filter((s) => s.student.id === userId || s.tutor.id === userId)
      .map(toAdminSession)
      .sort(newestFirst),
    transactions: db.transactions.filter((t) => t.userId === userId).sort(newestFirst),
    reviews: db.reviews
      .filter((r) => r.tutorId === userId || r.studentId === userId)
      .map(toAdminReview)
      .sort(newestFirst),
  };
}

export async function suspendUser(userId: string, reason: string): Promise<AdminUser> {
  await delay(400);
  const admin = requireAdmin();
  const text = requireReason(reason);
  const user = findManagedUser(userId);
  if (user.id === admin.id) throwAppError(400, 'You cannot suspend your own account.');
  if (user.role === 'ADMIN') throwAppError(400, 'Admin accounts cannot be suspended.');
  if (user.suspended) throwAppError(409, 'This account is already suspended.');
  user.suspended = true;
  user.suspendedReason = text;
  user.suspendedAt = new Date().toISOString();
  appendAudit(admin, 'USER_SUSPENDED', 'USER', user.id, user.fullName, text);
  saveDb();
  return toAdminUser(user);
}

export async function reactivateUser(userId: string): Promise<AdminUser> {
  await delay(400);
  const admin = requireAdmin();
  const user = findManagedUser(userId);
  if (!user.suspended) throwAppError(409, 'This account is not suspended.');
  user.suspended = false;
  user.suspendedReason = null;
  user.suspendedAt = null;
  appendAudit(admin, 'USER_REACTIVATED', 'USER', user.id, user.fullName);
  saveDb();
  return toAdminUser(user);
}

export async function setTutorVerified(userId: string, verified: boolean): Promise<AdminUser> {
  await delay(350);
  const admin = requireAdmin();
  const user = findManagedUser(userId);
  const tutor = findTutorRecord(user, 'verified');
  if (verified) {
    const missing = missingChecks({
      bio: tutor.bio,
      subjects: tutor.subjects,
      hourlyRate: tutor.hourlyRate,
      availableDays: availableDays(tutor),
      assessedUnits: tutor.assessedUnits,
    });
    if (missing.length > 0) throwAppError(400, incompleteMessage(missing));
    // Approving makes every passed unit's score public.
    tutor.assessedUnits = (tutor.assessedUnits ?? []).map((u) => ({ ...u, approved: true }));
    clearVettingNote(tutor.id);
  } else {
    // An unverified tutor cannot stay featured.
    tutor.featured = false;
  }
  tutor.verified = verified;
  appendAudit(admin, verified ? 'TUTOR_VERIFIED' : 'TUTOR_UNVERIFIED', 'USER', user.id, user.fullName);
  saveDb();
  return toAdminUser(user);
}

export async function decideTutorUnit(userId: string, unit: string, approved: boolean): Promise<AdminUser> {
  await delay(350);
  const admin = requireAdmin();
  const user = findManagedUser(userId);
  const tutor = findTutorRecord(user, 'verified');
  const passed = tutor.assessedUnits?.find((u) => u.unit.toLowerCase() === unit.trim().toLowerCase());
  if (!passed) throwAppError(404, 'This tutor has not passed an assessment in that unit.');
  if (approved && !tutor.verified) throwAppError(400, 'Verify the tutor first. That approves every unit they have passed.');
  if (approved) passed.approved = true;
  else tutor.assessedUnits = tutor.assessedUnits?.filter((u) => u !== passed);
  appendAudit(admin, approved ? 'TUTOR_UNIT_APPROVED' : 'TUTOR_UNIT_REJECTED', 'USER', user.id, user.fullName, `${passed.score}% in ${passed.unit}`);
  saveDb();
  return toAdminUser(user);
}

export async function listAssessments(userId: string): Promise<AdminAssessment[]> {
  await delay(250);
  requireAdmin();
  return adminAssessments(userId);
}

export async function downloadAssessmentDocument(_documentId: string): Promise<Blob> {
  requireAdmin();
  throwAppError(404, 'Demo mode does not keep uploaded files.');
}

export async function setTutorFeatured(userId: string, featured: boolean): Promise<AdminUser> {
  await delay(350);
  const admin = requireAdmin();
  const user = findManagedUser(userId);
  const tutor = findTutorRecord(user, 'featured');
  if (featured && !tutor.verified) throwAppError(400, 'Only verified tutors can be featured.');
  tutor.featured = featured;
  appendAudit(admin, featured ? 'TUTOR_FEATURED' : 'TUTOR_UNFEATURED', 'USER', user.id, user.fullName);
  saveDb();
  return toAdminUser(user);
}

/** Send the tutor a note on what to fix; drops their verified/featured status. */
export async function requestTutorChanges(userId: string, note: string): Promise<AdminUser> {
  await delay(400);
  const admin = requireAdmin();
  const text = (note ?? '').trim();
  if (text.length < 3) {
    throwAppError(400, 'Write a note of at least 3 characters.', { note: 'At least 3 characters.' });
  }
  if (text.length > 500) {
    throwAppError(400, 'Keep the note under 500 characters.', { note: 'At most 500 characters.' });
  }
  const user = findManagedUser(userId);
  const tutor = findTutorRecord(user, 'sent change requests');
  tutor.verified = false;
  tutor.featured = false;
  const db = getDb();
  db.vettingNotes = { ...(db.vettingNotes ?? {}), [tutor.id]: { note: text, at: new Date().toISOString() } };
  appendAudit(admin, 'TUTOR_CHANGES_REQUESTED', 'USER', user.id, user.fullName, text);
  saveDb();
  return toAdminUser(user);
}

/**
 * Ledger-balanced: a credit to the user is a debit from the platform account
 * and vice versa. Both legs are recorded as ADJUSTMENT.
 */
export async function adjustWallet(userId: string, amount: number, reason: string): Promise<AdminUser> {
  await delay(600);
  const admin = requireAdmin();
  const value = Math.round(Number(amount));
  if (!Number.isFinite(value) || value === 0) {
    throwAppError(400, 'Enter a non-zero amount.', { amount: 'Enter a non-zero amount.' });
  }
  const text = requireReason(reason);
  const user = findManagedUser(userId);
  if (user.role === 'ADMIN') {
    throwAppError(400, 'Wallet adjustments apply to student and tutor accounts only.');
  }

  const userWallet = ensureWallet(user.id);
  const platformWallet = ensureWallet(PLATFORM_ID);
  if (value > 0 && platformWallet.availableBalance < value) {
    throwAppError(400, 'Platform balance is too low for this credit.', {
      amount: 'Platform balance is too low for this credit.',
    });
  }
  if (value < 0 && userWallet.availableBalance < -value) {
    throwAppError(400, "The user's available balance is too low for this debit.", {
      amount: "The user's available balance is too low for this debit.",
    });
  }

  const now = new Date().toISOString();
  userWallet.availableBalance += value;
  userWallet.updatedAt = now;
  platformWallet.availableBalance -= value;
  platformWallet.updatedAt = now;
  const description = `Adjustment: ${text}`;
  record(user.id, 'ADJUSTMENT', value, userWallet.availableBalance, description);
  record(PLATFORM_ID, 'ADJUSTMENT', -value, platformWallet.availableBalance, description);

  const signed = `${value > 0 ? '+' : '−'}UGX ${Math.abs(value).toLocaleString('en-US')}`;
  appendAudit(admin, 'WALLET_ADJUSTED', 'USER', user.id, user.fullName, `${signed} · ${text}`);
  saveDb();
  return toAdminUser(user);
}

// ── session operations ──

export async function cancelSession(sessionId: string, reason: string): Promise<AdminSession> {
  await delay(500);
  const admin = requireAdmin();
  const text = requireReason(reason);
  const db = getDb();
  const session = db.sessions.find((s) => s.id === sessionId);
  if (!session) throwAppError(404, 'We could not find that session.');
  if (session.status !== 'REQUESTED' && session.status !== 'ACCEPTED') {
    throwAppError(409, 'Only requested or accepted sessions can be cancelled.');
  }
  session.status = 'CANCELLED';
  session.cancelledBy = 'ADMIN';
  session.cancellationReason = text;
  session.mutualCancelRequestedBy = null;
  session.updatedAt = new Date().toISOString();
  // Full refund to the student, no penalties for anyone.
  refundSessionFunds(session);
  appendAudit(admin, 'SESSION_CANCELLED', 'SESSION', session.id, sessionLabel(session),
    `Full refund to ${session.student.fullName} · ${text}`);
  saveDb();
  return toAdminSession(session);
}

export async function listSessionMessages(sessionId: string): Promise<SessionMessage[]> {
  await delay(250);
  requireAdmin();
  const db = getDb();
  if (!db.sessions.some((s) => s.id === sessionId)) {
    throwAppError(404, 'We could not find that session.');
  }
  return db.messages
    .filter((m) => m.sessionId === sessionId)
    .sort((a, b) => new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime());
}

// ── reviews ──

export async function listReviews(): Promise<AdminReview[]> {
  await delay(250);
  requireAdmin();
  return getDb().reviews.map(toAdminReview).sort(newestFirst);
}

function findReview(reviewId: string): DemoReview {
  const review = getDb().reviews.find((r) => r.id === reviewId);
  if (!review) throwAppError(404, 'We could not find that review.');
  return review;
}

function reviewLabel(review: DemoReview): string {
  const admin = toAdminReview(review);
  return `${admin.student.fullName} → ${admin.tutor.fullName}`;
}

export async function hideReview(reviewId: string, reason: string): Promise<AdminReview> {
  await delay(350);
  const admin = requireAdmin();
  const text = requireReason(reason);
  const review = findReview(reviewId);
  review.hidden = true;
  review.hiddenReason = text;
  recomputeTutorRating(review.tutorId);
  appendAudit(admin, 'REVIEW_HIDDEN', 'REVIEW', review.id, reviewLabel(review), text);
  saveDb();
  return toAdminReview(review);
}

export async function restoreReview(reviewId: string): Promise<AdminReview> {
  await delay(350);
  const admin = requireAdmin();
  const review = findReview(reviewId);
  review.hidden = false;
  review.hiddenReason = null;
  recomputeTutorRating(review.tutorId);
  appendAudit(admin, 'REVIEW_RESTORED', 'REVIEW', review.id, reviewLabel(review));
  saveDb();
  return toAdminReview(review);
}

// ── announcements ──

const AUDIENCES: AnnouncementAudience[] = ['ALL', 'STUDENTS', 'TUTORS'];
const TONES: AnnouncementTone[] = ['INFO', 'SUCCESS', 'WARNING'];
const AUDIENCE_LABEL: Record<AnnouncementAudience, string> = {
  ALL: 'everyone',
  STUDENTS: 'students',
  TUTORS: 'tutors',
};

export async function listAnnouncements(): Promise<Announcement[]> {
  await delay(250);
  requireAdmin();
  return getDb().announcements.map((a) => ({ ...a })).sort(newestFirst);
}

export async function createAnnouncement(payload: NewAnnouncement): Promise<Announcement> {
  await delay(400);
  const admin = requireAdmin();
  const title = (payload.title ?? '').trim();
  const body = (payload.body ?? '').trim();
  if (title.length < 3 || title.length > 120) {
    throwAppError(400, 'The title must be 3 to 120 characters.', { title: '3 to 120 characters.' });
  }
  if (body.length < 3 || body.length > 1000) {
    throwAppError(400, 'The message must be 3 to 1,000 characters.', { body: '3 to 1,000 characters.' });
  }
  if (!AUDIENCES.includes(payload.audience)) throwAppError(400, 'Choose who should see this announcement.');
  if (!TONES.includes(payload.tone)) throwAppError(400, 'Choose a tone for this announcement.');
  let expiresAt: string | null = null;
  if (payload.expiresAt) {
    const when = new Date(payload.expiresAt);
    if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
      throwAppError(400, 'The end date must be in the future.', { expiresAt: 'Pick a future date.' });
    }
    expiresAt = when.toISOString();
  }
  const announcement: Announcement = {
    id: createId('announcement'),
    title,
    body,
    audience: payload.audience,
    tone: payload.tone,
    active: true,
    createdAt: new Date().toISOString(),
    expiresAt,
    createdByName: admin.fullName,
  };
  const db = getDb();
  db.announcements.unshift(announcement);
  const tone = payload.tone.charAt(0) + payload.tone.slice(1).toLowerCase();
  appendAudit(admin, 'ANNOUNCEMENT_PUBLISHED', 'ANNOUNCEMENT', announcement.id, title,
    `Audience: ${AUDIENCE_LABEL[payload.audience]} · ${tone}`);
  saveDb();
  return { ...announcement };
}

function findAnnouncement(id: string): Announcement {
  const announcement = getDb().announcements.find((a) => a.id === id);
  if (!announcement) throwAppError(404, 'We could not find that announcement.');
  return announcement;
}

export async function endAnnouncement(id: string): Promise<Announcement> {
  await delay(300);
  const admin = requireAdmin();
  const announcement = findAnnouncement(id);
  announcement.active = false;
  appendAudit(admin, 'ANNOUNCEMENT_ENDED', 'ANNOUNCEMENT', announcement.id, announcement.title);
  saveDb();
  return { ...announcement };
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await delay(300);
  const admin = requireAdmin();
  const announcement = findAnnouncement(id);
  const db = getDb();
  db.announcements = db.announcements.filter((a) => a.id !== id);
  appendAudit(admin, 'ANNOUNCEMENT_DELETED', 'ANNOUNCEMENT', announcement.id, announcement.title);
  saveDb();
}

// ── platform ──

function currentSettings(): PlatformSettings {
  return {
    platformFeePercent: getDb().settings.platformFeePercent,
    cancellationFreeHours: 24,
    timeZone: 'Africa/Kampala',
  };
}

export async function getSettings(): Promise<PlatformSettings> {
  await delay(200);
  requireAdmin();
  return currentSettings();
}

export async function updateSettings(payload: { platformFeePercent: number }): Promise<PlatformSettings> {
  await delay(400);
  const admin = requireAdmin();
  const value = Number(payload.platformFeePercent);
  if (!Number.isFinite(value) || value < 0 || value > 50) {
    throwAppError(400, 'The platform fee must be between 0 and 50 percent.', {
      platformFeePercent: 'Between 0 and 50.',
    });
  }
  const db = getDb();
  const previous = db.settings.platformFeePercent;
  db.settings.platformFeePercent = value;
  appendAudit(admin, 'SETTINGS_UPDATED', 'SETTINGS', null, 'Platform fee',
    `Platform fee ${previous}% → ${value}% (new bookings only)`);
  saveDb();
  return currentSettings();
}

export async function listAuditLog(): Promise<AuditEntry[]> {
  await delay(250);
  requireAdmin();
  return getDb().auditLog.slice().sort(newestFirst).slice(0, 500);
}
