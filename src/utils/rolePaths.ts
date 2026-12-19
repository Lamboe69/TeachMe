import type { UserRole } from '@/types';

/** The landing page for each role after signing in. */
export function homePathFor(role: UserRole | null | undefined): string {
  switch (role) {
    case 'ADMIN':
      return '/admin';
    case 'TUTOR':
      return '/tutor/dashboard';
    default:
      return '/student/dashboard';
  }
}

/**
 * Returns `from` only when it is a same-app path (e.g. `/sessions/42`), so a
 * crafted `state.from` can never redirect off-site after sign-in.
 */
export function safeRedirectPath(from: unknown): string | null {
  if (typeof from !== 'string') return null;
  if (!from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return null;
  if (from === '/login' || from === '/register' || from.startsWith('/login?') || from.startsWith('/register?')) {
    return null;
  }
  return from;
}
