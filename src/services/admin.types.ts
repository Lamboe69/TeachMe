import type { AssessedUnit } from './assessment.types';
import type {
  Announcement,
  AnnouncementAudience,
  AnnouncementTone,
  Session,
  SessionMessage,
  User,
  Wallet,
  WalletTransaction,
} from '@/types';

export interface AdminStats {
  totalRevenue: number;
  pendingEscrow: number;
  totalSessions: number;
  completedSessions: number;
  cancelledSessions: number;
  activeTutors: number;
  totalStudents: number;
  totalUsers: number;
  platformWalletBalance: number;
}

export interface AdminUser extends User {
  wallet: Wallet | null;
  sessionCount: number;
  /** A suspended user cannot sign in, and a suspended tutor is hidden from search. */
  suspended: boolean;
  suspendedReason: string | null;
  suspendedAt: string | null;
  /** Tutors only (false for students). */
  verified: boolean;
  featured: boolean;
  /** Tutors only; null for students. */
  tutor: {
    subjects: string[];
    hourlyRate: number;
    rating: number | null;
    reviewCount: number;
    location: string | null;
    yearsExperience: number | null;
    /** Weekdays with availability switched on (0–7). */
    availableDays: number;
    /** Units passed in the assessment, including ones waiting for approval. */
    assessedUnits: AssessedUnit[];
  } | null;
  /** Tutors only: the last "changes requested" note an admin sent, if any. */
  vettingNote: string | null;
  vettingNoteAt: string | null;
}

export interface AdminSession extends Session {
  platformFee: number;
}

/** A review as an admin sees it, including hidden ones. */
export interface AdminReview {
  id: string;
  sessionId: string | null;
  subject: string | null;
  rating: number;
  comment: string;
  createdAt: string | null;
  hidden: boolean;
  hiddenReason: string | null;
  tutor: { id: string; fullName: string; avatarUrl: string | null };
  student: { id: string; fullName: string; avatarUrl: string | null };
}

/** Everything about one user, for the user detail drawer. */
export interface AdminUserDetail {
  user: AdminUser;
  /** Sessions where the user is the student or the tutor, newest first. */
  sessions: AdminSession[];
  /** The user's own wallet ledger, newest first. */
  transactions: WalletTransaction[];
  /** Reviews the tutor received, or the student wrote. */
  reviews: AdminReview[];
}

export type AuditAction =
  | 'USER_SUSPENDED'
  | 'USER_REACTIVATED'
  | 'TUTOR_VERIFIED'
  | 'TUTOR_UNVERIFIED'
  | 'TUTOR_UNIT_APPROVED'
  | 'TUTOR_UNIT_REJECTED'
  | 'TUTOR_CHANGES_REQUESTED'
  | 'TUTOR_FEATURED'
  | 'TUTOR_UNFEATURED'
  | 'WALLET_ADJUSTED'
  | 'SESSION_CANCELLED'
  | 'DISPUTE_RESOLVED'
  | 'REVIEW_HIDDEN'
  | 'REVIEW_RESTORED'
  | 'ANNOUNCEMENT_PUBLISHED'
  | 'ANNOUNCEMENT_ENDED'
  | 'ANNOUNCEMENT_DELETED'
  | 'SETTINGS_UPDATED'
  | 'PLATFORM_WITHDRAWAL';

/** One admin action, recorded for accountability. */
export interface AuditEntry {
  id: string;
  action: AuditAction | string;
  adminId: string;
  adminName: string;
  targetType: 'USER' | 'SESSION' | 'REVIEW' | 'ANNOUNCEMENT' | 'SETTINGS' | 'WALLET' | string;
  targetId: string | null;
  /** Human-readable target, e.g. the user's name or "Calculus · 12 Dec". */
  targetLabel: string | null;
  details: string | null;
  createdAt: string | null;
}

export interface PlatformSettings {
  /** Percent of every session fee kept by the platform (0–50). Applies to new bookings only. */
  platformFeePercent: number;
  /** Read-only policy values, shown for reference. */
  cancellationFreeHours: number | null;
  timeZone: string | null;
}

export interface NewAnnouncement {
  title: string;
  body: string;
  audience: AnnouncementAudience;
  tone: AnnouncementTone;
  /** ISO instant; null means it runs until ended. */
  expiresAt: string | null;
}

export type { Announcement, SessionMessage };
