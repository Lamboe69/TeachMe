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
  subjects: string[];
  bio: string | null;
  hourlyRate: number;
  rating: number | null;
  reviewCount: number;
  sessionCount: number;
  yearsExperience: number | null;
  location: string | null;
  avatarUrl: string | null;
  availability?: AvailabilitySlot[] | null;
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
  | 'PENALTY_DEBT';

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
