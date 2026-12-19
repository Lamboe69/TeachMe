import { createBrowserRouter } from 'react-router-dom';
import { LazyOutlet } from '@/layouts/LazyOutlet';
import { RootLayout } from '@/layouts/RootLayout';
import { ErrorFallback } from '@/components/ErrorBoundary';
import { PublicOnly, RequireAuth, RequireRole, RequireAdmin } from './guards';
import {
  BookSessionPage,
  ContactPage,
  FeedbackPage,
  ForgotPasswordPage,
  HelpPage,
  LandingPage,
  LegalPage,
  LoginPage,
  NotFoundPage,
  RegisterPage,
  SessionDetailPage,
  SessionsPage,
  StudentDashboardPage,
  StudentProfilePage,
  TutorAssessmentPage,
  TutorAvailabilityPage,
  TutorDashboardPage,
  TutorProfileEditPage,
  TutorProfilePage,
  TutorSessionsPage,
  TutorsPage,
  UnauthorizedPage,
  WalletPage,
  AdminPage,
} from './lazy-pages';

/**
 * Application routes.
 *
 * Route guards are a UX convenience only — the Spring Boot API is the
 * authority on who may access which resource.
 */
const baseUrl = import.meta.env.BASE_URL;
const basename = baseUrl === '/' ? '/' : baseUrl.replace(/\/$/, '');

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <ErrorFallback />,
    children: [
      /* ----------------------------------------------- Public pages */
      { path: '/', element: <LandingPage /> },
      { path: '/tutors', element: <TutorsPage /> },
      { path: '/tutors/:id', element: <TutorProfilePage /> },
      { path: '/unauthorized', element: <UnauthorizedPage /> },
      { path: '/terms', element: <LegalPage doc="terms" /> },
      { path: '/privacy', element: <LegalPage doc="privacy" /> },
      { path: '/refund-policy', element: <LegalPage doc="refunds" /> },
      { path: '/contact', element: <ContactPage /> },

      /* ----------------------------------------- Student-only pages */
      {
        path: '/student/dashboard',
        element: (
          <RequireAuth>
            <RequireRole role="STUDENT">
              <StudentDashboardPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      {
        path: '/student/profile',
        element: (
          <RequireAuth>
            <RequireRole role="STUDENT">
              <StudentProfilePage />
            </RequireRole>
          </RequireAuth>
        ),
      },

      /* ------------------------------------------- Tutor-only pages */
      {
        path: '/tutor/dashboard',
        element: (
          <RequireAuth>
            <RequireRole role="TUTOR">
              <TutorDashboardPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      {
        path: '/tutor/profile/edit',
        element: (
          <RequireAuth>
            <RequireRole role="TUTOR">
              <TutorProfileEditPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      {
        path: '/tutor/assessment',
        element: (
          <RequireAuth>
            <RequireRole role="TUTOR">
              <TutorAssessmentPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      {
        path: '/tutor/availability',
        element: (
          <RequireAuth>
            <RequireRole role="TUTOR">
              <TutorAvailabilityPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      {
        path: '/tutor/sessions',
        element: (
          <RequireAuth>
            <RequireRole role="TUTOR">
              <TutorSessionsPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      /* ------------------------------------------------------- Wallet */
      {
        path: '/wallet',
        element: (
          <RequireAuth>
            <WalletPage />
          </RequireAuth>
        ),
      },

      /* --------------------------------------------------------- Help */
      {
        path: '/help',
        element: (
          <RequireAuth>
            <HelpPage />
          </RequireAuth>
        ),
      },

      /* --------------------------------------------- Shared sessions */
      {
        path: '/sessions',
        element: (
          <RequireAuth>
            <SessionsPage />
          </RequireAuth>
        ),
      },
      {
        path: '/sessions/:id',
        element: (
          <RequireAuth>
            <SessionDetailPage />
          </RequireAuth>
        ),
      },
      {
        path: '/sessions/book/:tutorId',
        element: (
          <RequireAuth>
            <RequireRole role={['STUDENT', 'TUTOR']}>
              <BookSessionPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      {
        path: '/sessions/:id/feedback',
        element: (
          <RequireAuth>
            <RequireRole role="STUDENT">
              <FeedbackPage />
            </RequireRole>
          </RequireAuth>
        ),
      },

      /* ------------------------------------------------------ Admin */
      {
        path: '/admin',
        element: (
          <RequireAdmin>
            <AdminPage />
          </RequireAdmin>
        ),
      },

      /* ------------------------------------------------------ 404 */
      { path: '*', element: <NotFoundPage /> },
    ],
  },

  /* ----------------------------------------------- Auth screens */
  {
    element: <LazyOutlet />,
    errorElement: <ErrorFallback />,
    children: [
      {
        path: '/login',
        element: (
          <PublicOnly>
            <LoginPage />
          </PublicOnly>
        ),
      },
      {
        path: '/register',
        element: (
          <PublicOnly>
            <RegisterPage />
          </PublicOnly>
        ),
      },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
    ],
  },
], { basename });
