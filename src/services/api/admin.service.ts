import type { AdminAssessment, AssessedUnit } from '../assessment.types';
import { apiClient } from './client';
import type { Announcement, Session, SessionMessage, Wallet, WalletTransaction } from '@/types';
import type { DisputeOutcome } from '../types';
import { mapAnnouncement, mapSession, mapSessionMessage } from './mappers';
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

const BASE = '/api/admin';

type Json = Record<string, unknown>;

function asList<T>(data: unknown, map: (item: unknown) => T): T[] {
  const record = (data ?? {}) as Json;
  const raw = Array.isArray(data)
    ? data
    : ((record['content'] ?? record['data'] ?? []) as unknown[]);
  return (Array.isArray(raw) ? raw : []).map(map);
}

function mapStats(data: unknown): AdminStats {
  const r = (data ?? {}) as Json;
  return {
    totalRevenue: Number(r['totalRevenue'] ?? 0),
    pendingEscrow: Number(r['pendingEscrow'] ?? 0),
    totalSessions: Number(r['totalSessions'] ?? 0),
    completedSessions: Number(r['completedSessions'] ?? 0),
    cancelledSessions: Number(r['cancelledSessions'] ?? 0),
    activeTutors: Number(r['activeTutors'] ?? 0),
    totalStudents: Number(r['totalStudents'] ?? 0),
    totalUsers: Number(r['totalUsers'] ?? 0),
    platformWalletBalance: Number(r['platformWalletBalance'] ?? 0),
  };
}

function mapWallet(data: unknown): Wallet {
  const r = (data ?? {}) as Json;
  return {
    userId: String(r['userId'] ?? r['user_id'] ?? ''),
    availableBalance: Number(r['availableBalance'] ?? 0),
    escrowBalance: Number(r['escrowBalance'] ?? 0),
    debtBalance: Number(r['debtBalance'] ?? 0),
    acceptedCancellationCount: Number(r['acceptedCancellationCount'] ?? 0),
    currency: 'UGX',
    updatedAt: (r['updatedAt'] ?? null) as string | null,
  };
}

function str(value: unknown): string | null {
  return value === undefined || value === null || value === '' ? null : String(value);
}

function numOrNull(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function bool(value: unknown): boolean {
  return value === true || value === 'true';
}

function mapTutorDetails(data: unknown): AdminUser['tutor'] {
  if (!data || typeof data !== 'object') return null;
  const t = data as Json;
  const subjects = Array.isArray(t['subjects'])
    ? (t['subjects'] as unknown[]).map((entry) => String(entry)).filter(Boolean)
    : [];
  return {
    subjects,
    hourlyRate: Number(t['hourlyRate'] ?? t['hourly_rate'] ?? 0),
    rating: numOrNull(t['rating']),
    reviewCount: Number(t['reviewCount'] ?? t['review_count'] ?? 0),
    location: str(t['location']),
    yearsExperience: numOrNull(t['yearsExperience'] ?? t['years_experience']),
    availableDays: Number(t['availableDays'] ?? t['available_days'] ?? 0),
    assessedUnits: Array.isArray(t['assessedUnits']) ? (t['assessedUnits'] as AssessedUnit[]) : [],
  };
}

export function mapAdminUser(data: unknown): AdminUser {
  const r = (data ?? {}) as Json;
  const wallet = r['wallet'] ? mapWallet(r['wallet']) : null;
  const suspended = bool(r['suspended']);
  return {
    id: String(r['id'] ?? ''),
    fullName: String(r['fullName'] ?? r['full_name'] ?? ''),
    email: String(r['email'] ?? ''),
    role: String(r['role'] ?? 'STUDENT') as AdminUser['role'],
    avatarUrl: (r['avatarUrl'] ?? r['avatar_url'] ?? null) as string | null,
    bio: str(r['bio']),
    phone: str(r['phone']),
    createdAt: (r['createdAt'] ?? r['created_at'] ?? null) as string | null,
    wallet,
    sessionCount: Number(r['sessionCount'] ?? 0),
    suspended,
    suspendedReason: str(r['suspendedReason'] ?? r['suspended_reason']),
    suspendedAt: str(r['suspendedAt'] ?? r['suspended_at']),
    verified: bool(r['verified']),
    featured: bool(r['featured']),
    tutor: mapTutorDetails(r['tutor']),
    vettingNote: str(r['vettingNote'] ?? r['vetting_note']),
    vettingNoteAt: str(r['vettingNoteAt'] ?? r['vetting_note_at']),
  };
}

function mapPerson(data: unknown): AdminReview['tutor'] {
  const p = (data ?? {}) as Json;
  return {
    id: String(p['id'] ?? ''),
    fullName: String(p['fullName'] ?? p['full_name'] ?? ''),
    avatarUrl: str(p['avatarUrl'] ?? p['avatar_url']),
  };
}

export function mapAdminReview(data: unknown): AdminReview {
  const r = (data ?? {}) as Json;
  return {
    id: String(r['id'] ?? ''),
    sessionId: str(r['sessionId'] ?? r['session_id']),
    subject: str(r['subject']),
    rating: Number(r['rating'] ?? 0),
    comment: String(r['comment'] ?? ''),
    createdAt: str(r['createdAt'] ?? r['created_at']),
    hidden: bool(r['hidden']),
    hiddenReason: str(r['hiddenReason'] ?? r['hidden_reason']),
    tutor: mapPerson(r['tutor']),
    student: mapPerson(r['student']),
  };
}

export function mapAuditEntry(data: unknown): AuditEntry {
  const r = (data ?? {}) as Json;
  return {
    id: String(r['id'] ?? ''),
    action: String(r['action'] ?? ''),
    adminId: String(r['adminId'] ?? r['admin_id'] ?? ''),
    adminName: String(r['adminName'] ?? r['admin_name'] ?? ''),
    targetType: String(r['targetType'] ?? r['target_type'] ?? ''),
    targetId: str(r['targetId'] ?? r['target_id']),
    targetLabel: str(r['targetLabel'] ?? r['target_label']),
    details: str(r['details']),
    createdAt: str(r['createdAt'] ?? r['created_at']),
  };
}

export function mapPlatformSettings(data: unknown): PlatformSettings {
  const r = (data ?? {}) as Json;
  return {
    platformFeePercent: Number(r['platformFeePercent'] ?? r['platform_fee_percent'] ?? 0),
    cancellationFreeHours: numOrNull(r['cancellationFreeHours'] ?? r['cancellation_free_hours']),
    timeZone: str(r['timeZone'] ?? r['time_zone']),
  };
}

export function mapAdminSession(data: unknown): AdminSession {
  const r = (data ?? {}) as Json;
  const s = (r['student'] ?? {}) as Json;
  const t = (r['tutor'] ?? {}) as Json;
  return {
    id: String(r['id'] ?? ''),
    subject: String(r['subject'] ?? ''),
    status: String(r['status'] ?? 'REQUESTED') as AdminSession['status'],
    scheduledAt: (r['scheduledAt'] ?? r['scheduled_at'] ?? '') as string,
    fee: Number(r['fee'] ?? 0),
    platformFee: Number(r['platformFee'] ?? r['platform_fee'] ?? 0),
    createdAt: (r['createdAt'] ?? r['created_at'] ?? null) as string | null,
    updatedAt: (r['updatedAt'] ?? r['updated_at'] ?? null) as string | null,
    hasReview: Boolean(r['hasReview'] ?? false),
    durationMinutes: Number(r['durationMinutes'] ?? 60),
    message: null,
    notes: null,
    cancelledBy: (r['cancelledBy'] ?? null) as string | null,
    cancellationReason: (r['cancellationReason'] ?? null) as string | null,
    mutualCancelRequestedBy: null,
    disputedBy: (r['disputedBy'] ?? null) as string | null,
    disputedAt: null,
    disputeReason: (r['disputeReason'] ?? null) as string | null,
    disputeResolution: (r['disputeResolution'] ?? null) as string | null,
    studentConfirmedAt: null,
    tutorConfirmedAt: null,
    reviewId: null,
    student: {
      id: String(s['id'] ?? ''),
      fullName: String(s['fullName'] ?? s['full_name'] ?? ''),
      email: String(s['email'] ?? ''),
      role: 'STUDENT' as const,
      avatarUrl: (s['avatarUrl'] ?? null) as string | null,
      bio: null,
      phone: null,
      createdAt: null,
    },
    tutor: {
      id: String(t['id'] ?? ''),
      fullName: String(t['fullName'] ?? t['full_name'] ?? ''),
      email: (t['email'] ?? null) as string | null,
      subjects: [],
      bio: (t['bio'] ?? null) as string | null,
      hourlyRate: Number(t['hourlyRate'] ?? t['hourly_rate'] ?? 0),
      rating: t['rating'] != null ? Number(t['rating']) : null,
      reviewCount: Number(t['reviewCount'] ?? 0),
      sessionCount: Number(t['sessionCount'] ?? 0),
      yearsExperience: t['yearsExperience'] != null ? Number(t['yearsExperience']) : null,
      location: (t['location'] ?? null) as string | null,
      avatarUrl: (t['avatarUrl'] ?? null) as string | null,
    },
  };
}

function mapTransaction(data: unknown): WalletTransaction {
  const r = (data ?? {}) as Json;
  return {
    id: String(r['id'] ?? ''),
    userId: String(r['userId'] ?? r['user_id'] ?? ''),
    type: String(r['type'] ?? 'TOP_UP') as WalletTransaction['type'],
    amount: Number(r['amount'] ?? 0),
    balanceAfter: Number(r['balanceAfter'] ?? r['balance_after'] ?? 0),
    sessionId: (r['sessionId'] ?? r['session_id'] ?? null) as string | null,
    description: String(r['description'] ?? ''),
    reference: (r['reference'] ?? null) as string | null,
    createdAt: (r['createdAt'] ?? r['created_at'] ?? null) as string | null,
  };
}

export interface MonthlyRevenue {
  month: string;
  revenue: number;
  sessions: number;
}

export async function getStats(): Promise<AdminStats> {
  const { data } = await apiClient.get(`${BASE}/stats`);
  return mapStats(data);
}

export async function listUsers(): Promise<AdminUser[]> {
  const { data } = await apiClient.get(`${BASE}/users`);
  return asList(data, mapAdminUser);
}

export async function listSessions(): Promise<AdminSession[]> {
  const { data } = await apiClient.get(`${BASE}/sessions`);
  return asList(data, mapAdminSession);
}

export async function getMonthlyRevenue(): Promise<MonthlyRevenue[]> {
  const { data } = await apiClient.get(`${BASE}/monthly-revenue`);
  return asList(data, (item) => {
    const r = (item ?? {}) as Json;
    return {
      month: String(r['month'] ?? ''),
      revenue: Number(r['revenue'] ?? 0),
      sessions: Number(r['sessions'] ?? 0),
    };
  });
}

export async function getPlatformWallet(): Promise<Wallet> {
  const { data } = await apiClient.get(`${BASE}/wallet`);
  return mapWallet(data);
}

export async function listTransactions(): Promise<WalletTransaction[]> {
  const { data } = await apiClient.get(`${BASE}/transactions`);
  return asList(data, mapTransaction);
}

export async function listPlatformTransactions(): Promise<WalletTransaction[]> {
  const { data } = await apiClient.get(`${BASE}/wallet/transactions`);
  return asList(data, mapTransaction);
}

export async function withdrawPlatformFunds(amount: number, phone: string): Promise<Wallet> {
  const { data } = await apiClient.post(`${BASE}/withdraw`, { amount, phone });
  return mapWallet(data);
}

export async function resolveDispute(
  sessionId: string,
  outcome: DisputeOutcome,
  note?: string,
): Promise<Session> {
  const { data } = await apiClient.post(`${BASE}/sessions/${sessionId}/resolve-dispute`, {
    outcome,
    note: note?.trim() || null,
  });
  return mapSession(data);
}

// ── user operations ──

export async function getUser(userId: string): Promise<AdminUserDetail> {
  const { data } = await apiClient.get(`${BASE}/users/${userId}`);
  const r = (data ?? {}) as Json;
  return {
    user: mapAdminUser(r['user']),
    sessions: asList(r['sessions'], mapAdminSession),
    transactions: asList(r['transactions'], mapTransaction),
    reviews: asList(r['reviews'], mapAdminReview),
  };
}

export async function suspendUser(userId: string, reason: string): Promise<AdminUser> {
  const { data } = await apiClient.post(`${BASE}/users/${userId}/suspend`, { reason: reason.trim() });
  return mapAdminUser(data);
}

export async function reactivateUser(userId: string): Promise<AdminUser> {
  const { data } = await apiClient.post(`${BASE}/users/${userId}/reactivate`);
  return mapAdminUser(data);
}

export async function downloadAssessmentDocument(documentId: string): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(`${BASE}/assessment-documents/${documentId}`, { responseType: 'blob' });
  return data;
}

export async function setTutorVerified(userId: string, verified: boolean): Promise<AdminUser> {
  const { data } = await apiClient.post(`${BASE}/users/${userId}/verify`, { verified });
  return mapAdminUser(data);
}

export async function decideTutorUnit(userId: string, unit: string, approved: boolean): Promise<AdminUser> {
  const { data } = await apiClient.post(`${BASE}/users/${userId}/units`, { unit, approved });
  return mapAdminUser(data);
}

export async function listAssessments(userId: string): Promise<AdminAssessment[]> {
  return (await apiClient.get<AdminAssessment[]>(`${BASE}/users/${userId}/assessments`)).data;
}

export async function setTutorFeatured(userId: string, featured: boolean): Promise<AdminUser> {
  const { data } = await apiClient.post(`${BASE}/users/${userId}/feature`, { featured });
  return mapAdminUser(data);
}

export async function requestTutorChanges(userId: string, note: string): Promise<AdminUser> {
  const { data } = await apiClient.post(`${BASE}/users/${userId}/request-changes`, { note: note.trim() });
  return mapAdminUser(data);
}

export async function adjustWallet(userId: string, amount: number, reason: string): Promise<AdminUser> {
  const { data } = await apiClient.post(`${BASE}/users/${userId}/wallet-adjustment`, {
    amount: Math.round(amount),
    reason: reason.trim(),
  });
  return mapAdminUser(data);
}

// ── session operations ──

export async function cancelSession(sessionId: string, reason: string): Promise<AdminSession> {
  const { data } = await apiClient.post(`${BASE}/sessions/${sessionId}/cancel`, {
    reason: reason.trim(),
  });
  return mapAdminSession(data);
}

export async function listSessionMessages(sessionId: string): Promise<SessionMessage[]> {
  const { data } = await apiClient.get(`${BASE}/sessions/${sessionId}/messages`);
  return asList(data, mapSessionMessage);
}

// ── reviews ──

export async function listReviews(): Promise<AdminReview[]> {
  const { data } = await apiClient.get(`${BASE}/reviews`);
  return asList(data, mapAdminReview);
}

export async function hideReview(reviewId: string, reason: string): Promise<AdminReview> {
  const { data } = await apiClient.post(`${BASE}/reviews/${reviewId}/hide`, { reason: reason.trim() });
  return mapAdminReview(data);
}

export async function restoreReview(reviewId: string): Promise<AdminReview> {
  const { data } = await apiClient.post(`${BASE}/reviews/${reviewId}/restore`);
  return mapAdminReview(data);
}

// ── announcements ──

export async function listAnnouncements(): Promise<Announcement[]> {
  const { data } = await apiClient.get(`${BASE}/announcements`);
  return asList(data, mapAnnouncement);
}

export async function createAnnouncement(payload: NewAnnouncement): Promise<Announcement> {
  const { data } = await apiClient.post(`${BASE}/announcements`, {
    title: payload.title.trim(),
    body: payload.body.trim(),
    audience: payload.audience,
    tone: payload.tone,
    expiresAt: payload.expiresAt || null,
  });
  return mapAnnouncement(data);
}

export async function endAnnouncement(id: string): Promise<Announcement> {
  const { data } = await apiClient.post(`${BASE}/announcements/${id}/end`);
  return mapAnnouncement(data);
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await apiClient.delete(`${BASE}/announcements/${id}`);
}

// ── platform ──

export async function getSettings(): Promise<PlatformSettings> {
  const { data } = await apiClient.get(`${BASE}/settings`);
  return mapPlatformSettings(data);
}

export async function updateSettings(payload: { platformFeePercent: number }): Promise<PlatformSettings> {
  const { data } = await apiClient.put(`${BASE}/settings`, {
    platformFeePercent: payload.platformFeePercent,
  });
  return mapPlatformSettings(data);
}

export async function listAuditLog(): Promise<AuditEntry[]> {
  const { data } = await apiClient.get(`${BASE}/audit-log`);
  return asList(data, mapAuditEntry);
}
