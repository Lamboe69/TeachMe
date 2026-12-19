import { throwAppError } from '@/utils/apiError';
import type { Announcement } from '@/types';
import { findUserById, getDb } from './db';

function delay(ms = 200): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/** Active, unexpired announcements for the signed-in user's role, newest first. */
export async function listActive(): Promise<Announcement[]> {
  await delay();
  const db = getDb();
  const user = db.currentUserId ? findUserById(db.currentUserId) : undefined;
  if (!user) throwAppError(401, 'Your session has expired. Please sign in again.');
  const now = Date.now();
  return db.announcements
    .filter((a) => a.active && (!a.expiresAt || new Date(a.expiresAt).getTime() > now))
    .filter((a) => {
      if (user.role === 'ADMIN' || a.audience === 'ALL') return true;
      return user.role === 'TUTOR' ? a.audience === 'TUTORS' : a.audience === 'STUDENTS';
    })
    .map((a) => ({ ...a }))
    .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
}
