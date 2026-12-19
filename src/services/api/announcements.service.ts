import { apiClient } from './client';
import { mapAnnouncement, mapList } from './mappers';
import type { Announcement } from '@/types';

/** Active, unexpired announcements for the signed-in user's role, newest first. */
export async function listActive(): Promise<Announcement[]> {
  const { data } = await apiClient.get('/api/announcements');
  return mapList(data, mapAnnouncement);
}
