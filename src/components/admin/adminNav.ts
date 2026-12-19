import {
  AlertTriangle,
  BadgeCheck,
  CalendarCheck,
  LayoutDashboard,
  Megaphone,
  ScrollText,
  Settings2,
  Star,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export type AdminSection =
  | 'overview'
  | 'revenue'
  | 'users'
  | 'tutors'
  | 'sessions'
  | 'disputes'
  | 'reviews'
  | 'announcements'
  | 'settings'
  | 'audit';

export type AdminNavGroup = 'Insights' | 'Operations' | 'Trust & safety' | 'Platform';

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = ['Insights', 'Operations', 'Trust & safety', 'Platform'];

export const ADMIN_NAV: Array<{
  id: AdminSection;
  label: string;
  icon: LucideIcon;
  description: string;
  group: AdminNavGroup;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, description: 'How the platform is doing today', group: 'Insights' },
  { id: 'revenue', label: 'Revenue', icon: Wallet, description: 'Platform ledger, income and payouts', group: 'Insights' },
  { id: 'users', label: 'Users', icon: Users, description: 'Every student and tutor account', group: 'Operations' },
  { id: 'tutors', label: 'Tutor vetting', icon: BadgeCheck, description: 'Verify and feature tutors', group: 'Operations' },
  { id: 'sessions', label: 'Sessions', icon: CalendarCheck, description: 'Every booking on the platform', group: 'Operations' },
  { id: 'disputes', label: 'Disputes', icon: AlertTriangle, description: 'Sessions waiting for a decision', group: 'Operations' },
  { id: 'reviews', label: 'Reviews', icon: Star, description: 'Moderate what students say about tutors', group: 'Trust & safety' },
  { id: 'announcements', label: 'Announcements', icon: Megaphone, description: 'Banners shown to students and tutors', group: 'Platform' },
  { id: 'settings', label: 'Settings', icon: Settings2, description: 'Platform fee and policies', group: 'Platform' },
  { id: 'audit', label: 'Audit log', icon: ScrollText, description: 'Every action taken by an admin', group: 'Platform' },
];

export function isAdminSection(value: string | null): value is AdminSection {
  return ADMIN_NAV.some((n) => n.id === value);
}

/** One thing an admin should look at, shown in the bell menu and the overview queue. */
export interface AttentionItem {
  id: string;
  kind: 'dispute' | 'stale' | 'tutor' | 'debt';
  title: string;
  detail: string;
  /** Query string for the admin page, e.g. "?section=disputes". */
  link: string;
}
