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

export interface Services {
  auth: AuthService;
  tutors: TutorsService;
  sessions: SessionsService;
  reviews: ReviewsService;
  users: UsersService;
  wallet: WalletService;
}
