import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { formatUGX } from '@/utils/format';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { isAdminSection, type AdminSection, type AttentionItem } from '@/components/admin/adminNav';
import { staleRequests, unverifiedTutors } from '@/components/admin/analytics';
import { tutorVetting } from '@/components/admin/vetting';
import { OverviewSection } from '@/components/admin/OverviewSection';
import { RevenueSection } from '@/components/admin/RevenueSection';
import { UsersSection } from '@/components/admin/UsersSection';
import { TutorVettingSection } from '@/components/admin/TutorVettingSection';
import { SessionsSection } from '@/components/admin/SessionsSection';
import { DisputesSection } from '@/components/admin/DisputesSection';
import { ReviewsSection } from '@/components/admin/ReviewsSection';
import { AnnouncementsSection } from '@/components/admin/AnnouncementsSection';
import { SettingsSection } from '@/components/admin/SettingsSection';
import { AuditLogSection } from '@/components/admin/AuditLogSection';

/**
 * Admin console ("command center"). A separate, light back-office layout (not
 * the student/tutor app shell) with a page per area. The current section lives
 * in the URL (?section=revenue) so it survives a refresh and can be linked to;
 * user and session drawers add ?user= / ?session=.
 */
export function AdminPage() {
  const [params, setParams] = useSearchParams();
  const rawSection = params.get('section');
  const section: AdminSection = isAdminSection(rawSection) ? rawSection : 'overview';

  const stats = useAsyncData(() => services.admin.getStats(), []);
  const users = useAsyncData(() => services.admin.listUsers(), []);
  const sessions = useAsyncData(() => services.admin.listSessions(), []);
  const ledger = useAsyncData(() => services.admin.listPlatformTransactions(), []);
  const wallet = useAsyncData(() => services.admin.getPlatformWallet(), []);

  const { reload: reloadStats } = stats;
  const { reload: reloadUsers } = users;
  const { reload: reloadSessions } = sessions;
  const { reload: reloadLedger } = ledger;
  const { reload: reloadWallet } = wallet;
  const reloadAll = useCallback(() => {
    reloadStats();
    reloadUsers();
    reloadSessions();
    reloadLedger();
    reloadWallet();
  }, [reloadStats, reloadUsers, reloadSessions, reloadLedger, reloadWallet]);

  const navigate = useCallback(
    (next: AdminSection) => {
      setParams(next === 'overview' ? {} : { section: next });
      window.scrollTo({ top: 0 });
    },
    [setParams],
  );

  const loading = stats.loading || users.loading || sessions.loading || ledger.loading || wallet.loading;
  const firstError = stats.error ?? sessions.error ?? users.error ?? ledger.error ?? null;

  const { badges, attention } = useMemo(() => {
    const allSessions = sessions.data ?? [];
    const allUsers = users.data ?? [];
    const disputes = allSessions.filter((s) => s.status === 'DISPUTED');
    const stale = staleRequests(allSessions);
    const unverified = unverifiedTutors(allUsers);
    const newUnits = allUsers.filter((u) => u.role === 'TUTOR' && !u.suspended && tutorVetting(u).unitsToApprove.length);
    const debtors = allUsers.filter((u) => (u.wallet?.debtBalance ?? 0) > 0);
    const items: AttentionItem[] = [
      ...disputes.map<AttentionItem>((s) => ({
        id: `dispute-${s.id}`,
        kind: 'dispute',
        title: `Dispute: ${s.subject}`,
        detail: `${s.student.fullName} → ${s.tutor.fullName}${s.disputeReason ? ` · ${s.disputeReason}` : ''}`,
        link: '?section=disputes',
      })),
      ...stale.map<AttentionItem>((s) => ({
        id: `stale-${s.id}`,
        kind: 'stale',
        title: `Unanswered for 24h+: ${s.subject}`,
        detail: `${s.student.fullName} is waiting on ${s.tutor.fullName}`,
        link: `?section=sessions&session=${s.id}`,
      })),
      ...unverified.map<AttentionItem>((u) => ({
        id: `tutor-${u.id}`,
        kind: 'tutor',
        title: tutorVetting(u).complete && !u.vettingNote
          ? `${u.fullName} is ready to verify`
          : `${u.fullName} is not verified yet`,
        detail: u.vettingNote
          ? 'Changes requested — waiting on the tutor'
          : tutorVetting(u).complete
            ? (u.tutor?.subjects.join(', ') ?? u.email)
            : `Profile incomplete: ${tutorVetting(u).missing.length} item${tutorVetting(u).missing.length === 1 ? '' : 's'} missing`,
        link: `?section=tutors&user=${u.id}`,
      })),
      ...newUnits.map<AttentionItem>((u) => ({
        id: `units-${u.id}`,
        kind: 'tutor',
        title: `${u.fullName} passed a new unit`,
        detail: `${tutorVetting(u).unitsToApprove.map((unit) => unit.unit).join(', ')}: waiting for your approval`,
        link: `?section=tutors&user=${u.id}`,
      })),
      ...debtors.map<AttentionItem>((u) => ({
        id: `debt-${u.id}`,
        kind: 'debt',
        title: `${u.fullName} owes ${formatUGX(u.wallet?.debtBalance ?? 0)}`,
        detail: 'Cancellation penalty, deducted from their next earnings',
        link: `?section=users&user=${u.id}`,
      })),
    ];
    return {
      badges: { disputes: disputes.length, tutors: unverified.length + newUnits.length } as Partial<Record<AdminSection, number>>,
      attention: items,
    };
  }, [sessions.data, users.data]);

  return (
    <AdminLayout
      section={section}
      onNavigate={navigate}
      badges={badges}
      attention={attention}
      onRefresh={reloadAll}
      refreshing={loading}
      users={users.data}
      sessions={sessions.data}
    >
      {section === 'overview' && (
        <OverviewSection
          data={{ stats: stats.data, users: users.data, sessions: sessions.data, ledger: ledger.data, wallet: wallet.data }}
          attention={attention}
          loading={loading}
          error={firstError}
          onRetry={reloadAll}
          onNavigate={navigate}
        />
      )}
      {section === 'revenue' && (
        <RevenueSection
          stats={stats.data}
          wallet={wallet.data}
          ledger={ledger.data}
          loading={ledger.loading || wallet.loading}
          error={ledger.error ?? wallet.error}
          onRetry={reloadAll}
          onChanged={reloadAll}
        />
      )}
      {section === 'users' && (
        <UsersSection
          users={users.data}
          loading={users.loading}
          error={users.error}
          onRetry={reloadUsers}
          onChanged={reloadAll}
        />
      )}
      {section === 'tutors' && (
        <TutorVettingSection
          users={users.data}
          loading={users.loading}
          error={users.error}
          onRetry={reloadUsers}
          onChanged={reloadAll}
        />
      )}
      {section === 'sessions' && (
        <SessionsSection
          sessions={sessions.data}
          loading={sessions.loading}
          error={sessions.error}
          onRetry={reloadSessions}
          onChanged={reloadAll}
        />
      )}
      {section === 'disputes' && (
        <DisputesSection
          sessions={sessions.data}
          loading={sessions.loading}
          error={sessions.error}
          onRetry={reloadSessions}
          onChanged={reloadAll}
        />
      )}
      {section === 'reviews' && <ReviewsSection onChanged={reloadAll} />}
      {section === 'announcements' && <AnnouncementsSection />}
      {section === 'settings' && <SettingsSection />}
      {section === 'audit' && <AuditLogSection />}
    </AdminLayout>
  );
}
