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
