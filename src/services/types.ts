import type {
  CreateReviewRequest,
  CreateSessionRequest,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  TopUpRequest,
  UpdateProfileRequest,
  WithdrawRequest,
} from '@/types/api';
import type {
  CancelPreview,
  Page,
  Review,
  Session,
  SessionMessage,
  Tutor,
  TutorQuery,
  TutorSummary,
  User,
  Wallet,
  WalletTransaction,
} from '@/types';
import type {
  AdminReview,
  AdminSession,
  AdminStats,
  AdminUser,
  AdminUserDetail,
  AuditEntry,
  NewAnnouncement,
  PlatformSettings,
} from './admin.types';
import type { AdminAssessment, AssessmentAnswers, AssessmentOverview } from './assessment.types';
import type { Announcement } from '@/types';

export interface AuthService {
  register(payload: RegisterRequest): Promise<LoginResponse>;
  login(payload: LoginRequest): Promise<LoginResponse>;
  me(): Promise<User>;
  logout(): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
}

export interface TutorsService {
  list(query?: TutorQuery): Promise<Page<TutorSummary>>;
  get(id: string): Promise<Tutor>;
  getReviews(tutorId: string): Promise<Review[]>;
  getSubjects(): Promise<string[]>;
}

export interface SessionsService {
  listMine(): Promise<Session[]>;
  get(id: string): Promise<Session>;
  create(payload: CreateSessionRequest): Promise<Session>;
  updateStatus(id: string, status: string, reason?: string, cancellationReason?: string): Promise<Session>;
  getCancelPreview(id: string): Promise<CancelPreview>;
  requestMutualCancel(id: string, cancellationReason?: string): Promise<Session>;
  /** Report a problem with a session that has started; the fee is held for admin review. */
  raiseDispute(id: string, reason: string): Promise<Session>;
  listMessages(sessionId: string): Promise<SessionMessage[]>;
  sendMessage(sessionId: string, body: string): Promise<SessionMessage>;
  createChatTicket(sessionId: string): Promise<string>;
}

export interface ReviewsService {
  create(sessionId: string, payload: CreateReviewRequest): Promise<Review>;
}

export interface UsersService {
  getMe(): Promise<User>;
  updateMe(payload: UpdateProfileRequest): Promise<User>;
}

export interface WalletService {
  getWallet(): Promise<Wallet>;
  listTransactions(): Promise<WalletTransaction[]>;
  topUp(payload: TopUpRequest): Promise<Wallet>;
  withdraw(payload: WithdrawRequest): Promise<Wallet>;
}

export interface MonthlyRevenue {
  month: string;
  revenue: number;
  sessions: number;
}

export type DisputeOutcome = 'PAY_TUTOR' | 'REFUND_STUDENT';

export interface AdminService {
  getStats(): Promise<AdminStats>;
  listUsers(): Promise<AdminUser[]>;
  listSessions(): Promise<AdminSession[]>;
  getMonthlyRevenue(): Promise<MonthlyRevenue[]>;
  getPlatformWallet(): Promise<Wallet>;
  listTransactions(): Promise<WalletTransaction[]>;
  /** The platform ledger: fees and penalty shares received, and payouts made. */
  listPlatformTransactions(): Promise<WalletTransaction[]>;
  withdrawPlatformFunds(amount: number, phone: string): Promise<Wallet>;
  resolveDispute(sessionId: string, outcome: DisputeOutcome, note?: string): Promise<Session>;

  // ── user operations ──
  getUser(userId: string): Promise<AdminUserDetail>;
  /** Blocks sign-in and hides a tutor from search. reason is required (3–500 chars). */
  suspendUser(userId: string, reason: string): Promise<AdminUser>;
  reactivateUser(userId: string): Promise<AdminUser>;
  /**
   * Tutors only. Verifying fails (400) unless the profile is complete: a bio of at
   * least 40 characters, at least one subject, an hourly rate above 0, at least one
   * available weekday and a passed course unit assessment. Verifying also approves
   * every unit passed so far, which shows those scores to students.
   */
  setTutorVerified(userId: string, verified: boolean): Promise<AdminUser>;
  /**
   * Approves or rejects one passed unit. Approving needs a verified tutor; rejecting
   * removes the pass, so the tutor must take a new quiz.
   */
  decideTutorUnit(userId: string, unit: string, approved: boolean): Promise<AdminUser>;
  /** Started and finished assessment attempts, newest first. */
  listAssessments(userId: string): Promise<AdminAssessment[]>;
  downloadAssessmentDocument(documentId: string): Promise<Blob>;
  /** Tutors only: sends the tutor a note on what to fix (3–500 chars); clears verification. */
  requestTutorChanges(userId: string, note: string): Promise<AdminUser>;
  /** Tutors only. Featured tutors are listed first. Only verified tutors can be featured. */
  setTutorFeatured(userId: string, featured: boolean): Promise<AdminUser>;
  /**
   * Signed amount in UGX: positive credits the user's available balance from the
   * platform account, negative debits it to the platform account. reason is required.
   */
  adjustWallet(userId: string, amount: number, reason: string): Promise<AdminUser>;

  // ── session operations ──
  /** Cancels a REQUESTED or ACCEPTED session with a full refund to the student and no penalties. */
  cancelSession(sessionId: string, reason: string): Promise<AdminSession>;
  /** The chat between student and tutor, oldest first. */
  listSessionMessages(sessionId: string): Promise<SessionMessage[]>;

  // ── reviews ──
  listReviews(): Promise<AdminReview[]>;
  /** Hidden reviews disappear from the tutor's profile and stop counting toward the rating. */
  hideReview(reviewId: string, reason: string): Promise<AdminReview>;
  restoreReview(reviewId: string): Promise<AdminReview>;

  // ── announcements ──
  listAnnouncements(): Promise<Announcement[]>;
  createAnnouncement(payload: NewAnnouncement): Promise<Announcement>;
  endAnnouncement(id: string): Promise<Announcement>;
  deleteAnnouncement(id: string): Promise<void>;

  // ── platform ──
  getSettings(): Promise<PlatformSettings>;
  updateSettings(payload: { platformFeePercent: number }): Promise<PlatformSettings>;
  listAuditLog(): Promise<AuditEntry[]>;
}

/** What signed-in students and tutors see. */
export interface AnnouncementsService {
  /** Active, unexpired announcements for the current user's role, newest first. */
  listActive(): Promise<Announcement[]>;
}

/** The tutor entrance assessment. Every call but saveAnswers returns the refreshed overview. */
export interface AssessmentsService {
  getOverview(): Promise<AssessmentOverview>;
  /** Uploads lecture notes and has a quiz written from them. Can take a minute or two. */
  prepare(unit: string, notes: File[]): Promise<AssessmentOverview>;
  /** Starts the clock and reveals the questions. */
  start(id: string): Promise<AssessmentOverview>;
  /** Only before the quiz is started. */
  discard(id: string): Promise<AssessmentOverview>;
  saveAnswers(id: string, payload: AssessmentAnswers): Promise<void>;
  /** Locks the answers and marks them. Safe to call again if marking failed. */
  submit(id: string, payload: AssessmentAnswers): Promise<AssessmentOverview>;
}

export interface Services {
  admin: AdminService;
  announcements: AnnouncementsService;
  assessments: AssessmentsService;
  auth: AuthService;
  tutors: TutorsService;
  sessions: SessionsService;
  reviews: ReviewsService;
  users: UsersService;
  wallet: WalletService;
}
