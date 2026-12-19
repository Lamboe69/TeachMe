import { describe, expect, it } from 'vitest';
import { mapSession, mapTutor, mapTutorSummary } from '@/services/api/mappers';

describe('api availability mapping', () => {
  it('preserves backend weekly windows on tutors', () => {
    const tutor = mapTutor({
      id: 'tutor-1',
      fullName: 'Sarah Nakato',
      availability: [
        {
          day: 'Monday',
          enabled: true,
          start: '09:00',
          end: '12:00',
          slots: [],
        },
      ],
    });

    expect(tutor.availability).toEqual([
      {
        day: 'Monday',
        enabled: true,
        start: '09:00',
        end: '12:00',
      },
    ]);
  });

  it('preserves exact bookable slots and disabled days', () => {
    const tutor = mapTutorSummary({
      id: 'tutor-2',
      availability: [
        {
          day: 'tuesday',
          enabled: false,
          start: '14:00',
          end: '17:00',
          slots: ['14:00', '16:00'],
        },
      ],
    });

    expect(tutor.availability).toEqual([
      {
        day: 'Tuesday',
        enabled: false,
        start: '14:00',
        end: '17:00',
        slots: ['14:00', '16:00'],
      },
    ]);
  });

  it('maps availability on tutors embedded in sessions', () => {
    const session = mapSession({
      id: 'session-1',
      tutor: {
        id: 'tutor-3',
        fullName: 'Mary Acayo',
        availability: [{ day: 'Friday', enabled: true, start: '08:00', end: '11:00' }],
      },
    });

    expect(session.tutor.availability?.[0]?.day).toBe('Friday');
  });

  it('returns an empty schedule when the API omits availability', () => {
    expect(mapTutor({ id: 'tutor-4', fullName: 'Peter' }).availability).toEqual([]);
  });
});

describe('admin console mapping', () => {
  it('passes tutor verified/featured flags through only when sent', async () => {
    const { mapTutorSummary: map } = await import('@/services/api/mappers');
    expect(map({ id: 't', verified: true, featured: false })).toMatchObject({ verified: true, featured: false });
    expect('verified' in map({ id: 't' })).toBe(false);
  });

  it('maps announcements tolerantly', async () => {
    const { mapAnnouncement } = await import('@/services/api/mappers');
    expect(
      mapAnnouncement({ id: 7, title: 'Hi', body: 'There', audience: 'tutors', tone: 'warning', active: false }),
    ).toMatchObject({ id: '7', audience: 'TUTORS', tone: 'WARNING', active: false, expiresAt: null });
    expect(mapAnnouncement({ audience: 'nobody' })).toMatchObject({ audience: 'ALL', tone: 'INFO' });
  });

  it('maps admin users with moderation fields and tutor details', async () => {
    const { mapAdminUser } = await import('@/services/api/admin.service');
    const user = mapAdminUser({
      id: 'u1',
      fullName: 'Sarah',
      email: 's@x.ug',
      role: 'TUTOR',
      phone: '+256700',
      suspended: true,
      suspendedReason: 'Fraud',
      suspendedAt: '2026-12-01T10:00:00Z',
      verified: true,
      featured: false,
      tutor: { subjects: ['Maths'], hourlyRate: 40000, rating: 4.5, reviewCount: 3, location: 'Kampala', yearsExperience: null },
    });
    expect(user).toMatchObject({
      phone: '+256700',
      bio: null,
      suspended: true,
      suspendedReason: 'Fraud',
      verified: true,
      featured: false,
      tutor: { subjects: ['Maths'], hourlyRate: 40000, rating: 4.5, reviewCount: 3, yearsExperience: null },
    });
    expect(mapAdminUser({ id: 'u2', role: 'STUDENT' })).toMatchObject({ suspended: false, tutor: null });
  });
});
