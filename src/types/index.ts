import type { AssessedUnit } from '@/services/assessment.types';

/**
 * Domain models used across the Tutor UG frontend.
 */

export type UserRole = 'STUDENT' | 'TUTOR' | 'ADMIN';

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  phone: string | null;
  bio: string | null;
  avatarUrl: string | null;
  createdAt: string | null;
}

export interface AvailabilitySlot {
  day: string;
  enabled: boolean;
  start: string;
  end: string;
  slots?: string[];
}

export interface TutorSummary {
  id: string;
  fullName: string;
  email: string | null;
  /** Units students can book: passed and approved by an admin. */
  subjects: string[];
  /** Every unit the tutor listed, passed or not. Only for that tutor and admins. */
  listedSubjects?: string[];
  bio: string | null;
  hourlyRate: number;
  rating: number | null;
  reviewCount: number;
  sessionCount: number;
  yearsExperience: number | null;
  location: string | null;
  avatarUrl: string | null;
  availability?: AvailabilitySlot[] | null;
  /** Checked by an admin; shown as a "Verified" badge. */
  verified?: boolean;
  /** Promoted by an admin; listed first in search. */
  featured?: boolean;
  /** Units passed in the entrance assessment; separate from student ratings. */
  assessedUnits?: AssessedUnit[];
}

export interface Tutor extends TutorSummary {
  reviews: Review[];
}

export type SessionStatus =
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'DISPUTED'
  | 'UNKNOWN';

export interface Session {
  id: string;
  student: User;
  tutor: TutorSummary;
  subject: string;
  scheduledAt: string;
  durationMinutes: number | null;
  status: SessionStatus;
  message: string | null;
  fee: number | null;
  notes: string | null;
  studentConfirmedAt: string | null;
  tutorConfirmedAt: string | null;
  hasReview: boolean;
  reviewId: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  cancelledBy: string | null;
  cancellationReason: string | null;
  mutualCancelRequestedBy: string | null;
  /** Set when a participant reported a problem; the fee is held until an admin resolves it. */
  disputedBy: string | null;
  disputedAt: string | null;
  disputeReason: string | null;
  disputeResolution: string | null;
}

export interface SessionMessage {
  id: string;
  sessionId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string | null;
}

export interface Review {
  id: string;
  sessionId: string | null;
  tutorId: string;
  studentId: string | null;
  studentName: string | null;
  rating: number;
  comment: string;
  createdAt: string | null;
}

export interface TutorQuery {
  search?: string;
  subject?: string;
  minRating?: number;
  maxRate?: number;
  page?: number;
  size?: number;
}

export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export type MobileMoneyNetwork = 'MTN' | 'AIRTEL';

export type WalletTransactionType =
  | 'TOP_UP'
  | 'WITHDRAWAL'
  | 'SESSION_PAYMENT'
  | 'SESSION_EARNING'
  | 'REFUND'
  | 'CANCELLATION_PENALTY'
  | 'CANCELLATION_COMPENSATION'
  | 'PENALTY_DEBT'
  /** Platform ledger only: TutorUG's fee or penalty share. */
  | 'PLATFORM_FEE'
  /** A manual credit or debit made by an admin (mirrored on the platform ledger). */
  | 'ADJUSTMENT';

export interface Wallet {
  userId: string;
  availableBalance: number;
  escrowBalance: number;
  /** Outstanding penalty debt deducted from next earning. */
  debtBalance: number;
  /** How many accepted sessions this user has cancelled (for first-time grace). */
  acceptedCancellationCount: number;
  currency: 'UGX';
  updatedAt: string | null;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: WalletTransactionType;
  amount: number;
  balanceAfter: number;
  sessionId: string | null;
  description: string;
  reference: string | null;
  createdAt: string | null;
}

/** Shape returned by GET /api/sessions/{id}/cancel-preview */
export interface CancelPreview {
  cancellingRole: 'STUDENT' | 'TUTOR';
  sessionFee: number;
  penaltyAmount: number;
  refundToStudent: number;
  compensationToTutor: number;
  platformCut: number;
  tutorDebitAmount: number;
  isFirstTimeGrace: boolean;
  /** "FAR" (>=24h) | "MID" (6-24h) | "CLOSE" (<6h) */
  tier: 'FAR' | 'MID' | 'CLOSE';
  mutualCancelPending: boolean;
}

export type AnnouncementAudience = 'ALL' | 'STUDENTS' | 'TUTORS';
export type AnnouncementTone = 'INFO' | 'SUCCESS' | 'WARNING';

/** A platform-wide message published by an admin, shown as a banner in the app. */
export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  tone: AnnouncementTone;
  active: boolean;
  createdAt: string | null;
  expiresAt: string | null;
  createdByName: string | null;
}
