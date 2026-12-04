import type { Session, User, Wallet } from '@/types';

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
}

export interface AdminSession extends Session {
  platformFee: number;
}
