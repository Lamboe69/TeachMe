import { Suspense } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { DemoBanner } from '@/components/ui/DemoBanner';
import { HashScroll } from '@/hooks/HashScroll';
import { PageLoader } from '@/components/ui/Spinner';

/**
 * Pages that render their own full-height shell (sidebar + top bar), so the
 * global header/footer must not be shown — otherwise the fixed sidebar
 * overlaps them on desktop.
 */
const APP_SHELL_PATHS = new Set([
  '/tutors',
  '/student/dashboard',
  '/student/profile',
  '/tutor/dashboard',
  '/tutor/availability',
  '/tutor/assessment',
  '/sessions',
  '/wallet',
  '/help',
]);

function usesAppShell(pathname: string) {
  return (
    APP_SHELL_PATHS.has(pathname) ||
    pathname.startsWith('/tutor/profile') ||
    pathname === '/tutor/sessions' ||
    pathname.startsWith('/tutors/') ||
    pathname === '/sessions' ||
    pathname.startsWith('/sessions/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

/** Shell used by every page: header, content, footer. */
export function RootLayout() {
  const location = useLocation();
  const isLanding = location.pathname === '/';
  const showChrome = !isLanding && !usesAppShell(location.pathname);
  // Shell pages (and the landing page) render their own <main>; avoid nesting two.
  const Content = showChrome ? 'main' : 'div';

  return (
    <div
      className="flex min-h-screen flex-col"
      style={showChrome ? { background: '#030407' } : undefined}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-volt-400 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-night-950 focus:shadow-lg"
      >
        Skip to main content
      </a>
      <DemoBanner />
      {showChrome && <Header />}
      <Content id="main-content" className="flex-1">
        <HashScroll />
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </Content>
      {showChrome && <Footer />}
      <ScrollRestoration />
    </div>
  );
}
