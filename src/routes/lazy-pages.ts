import { lazy } from 'react';
import type { ComponentType } from 'react';

const CHUNK_RELOAD_KEY = 'tutorug.chunkReloaded';

/**
 * `React.lazy` with recovery from stale deployments: when a page chunk fails
 * to download (typically because a new build replaced the hashed file names)
 * the page is reloaded once to pick up the fresh `index.html`. A
 * sessionStorage flag prevents a reload loop if the network is simply down.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyPage<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const module = await factory();
      try {
        window.sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      } catch {
        /* storage unavailable */
      }
      return module;
    } catch (error) {
      let alreadyReloaded = true;
      try {
        alreadyReloaded = window.sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1';
        if (!alreadyReloaded) window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
      } catch {
        /* storage unavailable: do not risk a reload loop */
      }
      if (!alreadyReloaded) {
        window.location.reload();
        // Keep suspending until the reload happens.
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}

/**
 * Every page is loaded on demand.
 *
 * Learners often browse on a slow mobile connection, so the initial download
 * only contains the shell and the page the visitor actually asked for.
 */
export const LandingPage = lazyPage(() =>
  import('@/pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
export const RegisterPage = lazyPage(() =>
  import('@/pages/RegisterPageNew').then((m) => ({ default: m.RegisterPageNew })),
);
export const LoginPage = lazyPage(() =>
  import('@/pages/LoginPageNew').then((m) => ({ default: m.LoginPageNew })),
);
export const ForgotPasswordPage = lazyPage(() =>
  import('@/pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
export const StudentDashboardPage = lazyPage(() =>
  import('@/pages/StudentDashboardNew').then((m) => ({ default: m.StudentDashboardNew })),
);
export const StudentProfilePage = lazyPage(() =>
  import('@/pages/StudentProfilePageNew').then((m) => ({ default: m.StudentProfilePageNew })),
);
export const TutorsPage = lazyPage(() =>
  import('@/pages/TutorsPageNew').then((m) => ({ default: m.TutorsPageNew })),
);
export const TutorProfilePage = lazyPage(() =>
  import('@/pages/TutorProfilePageNew').then((m) => ({ default: m.TutorProfilePageNew })),
);
export const BookSessionPage = lazyPage(() =>
  import('@/pages/BookSessionPage').then((m) => ({ default: m.BookSessionPage })),
);
export const SessionsPage = lazyPage(() =>
  import('@/pages/SessionsPageNew').then((m) => ({ default: m.SessionsPageNew })),
);
export const SessionDetailPage = lazyPage(() =>
  import('@/pages/SessionDetailPage').then((m) => ({ default: m.SessionDetailPage })),
);
export const FeedbackPage = lazyPage(() =>
  import('@/pages/FeedbackPage').then((m) => ({ default: m.FeedbackPage })),
);
export const TutorDashboardPage = lazyPage(() =>
  import('@/pages/TutorDashboardNew').then((m) => ({ default: m.TutorDashboardNew })),
);
export const TutorSessionsPage = lazyPage(() =>
  import('@/pages/TutorSessionsPage').then((m) => ({ default: m.TutorSessionsPage })),
);
export const TutorProfileEditPage = lazyPage(() =>
  import('@/pages/TutorProfileEditPage').then((m) => ({ default: m.TutorProfileEditPage })),
);
export const TutorAvailabilityPage = lazyPage(() =>
  import('@/pages/TutorAvailabilityPage').then((m) => ({ default: m.TutorAvailabilityPage })),
);

export const WalletPage = lazyPage(() =>
  import('@/pages/WalletPage').then((m) => ({ default: m.WalletPage })),
);

export const HelpPage = lazyPage(() =>
  import('@/pages/HelpPage').then((m) => ({ default: m.HelpPage })),
);

export const UnauthorizedPage = lazyPage(() =>
  import('@/pages/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage })),
);
export const LegalPage = lazyPage(() =>
  import('@/pages/LegalPage').then((m) => ({ default: m.LegalPage })),
);
export const ContactPage = lazyPage(() =>
  import('@/pages/ContactPage').then((m) => ({ default: m.ContactPage })),
);
export const NotFoundPage = lazyPage(() =>
  import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

export const TutorAssessmentPage = lazyPage(() =>
  import('@/pages/TutorAssessmentPage').then((m) => ({ default: m.TutorAssessmentPage })),
);

export const AdminPage = lazyPage(() =>
  import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);

